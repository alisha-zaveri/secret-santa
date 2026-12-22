import { randomUUID } from 'node:crypto';
import { Hono, type Context } from 'hono';
import type { Gift, MyItem, Stats, Status } from '../shared/types.ts';
import { logEvent, type Db, type Queryable } from './db.ts';
import { fail, parse, type Env } from './http.ts';
import { cleanImage, imageUrl, isUniqueViolation, itemSchema, rejectSelfIdentifying, setImage } from './items.ts';

export async function getStats(db: Db): Promise<Stats> {
  const [stats] = await db.query<Stats>(
    `SELECT (SELECT count(*)::int FROM participants WHERE removed_at IS NULL) AS participants,
            count(*)::int AS items,
            count(*) FILTER (WHERE status = 'available')::int AS available,
            count(*) FILTER (WHERE status = 'claimed')::int AS claimed,
            count(*) FILTER (WHERE status = 'purchased')::int AS purchased
     FROM items`,
  );
  return stats!;
}

interface GiftRow {
  id: string;
  name: string;
  description: string;
  url: string | null;
  image_id: string | null;
  status: Status;
}
type Named = { id: string; name: string };

const common = (row: GiftRow) => ({
  id: row.id,
  name: row.name,
  description: row.description,
  url: row.url,
  imageUrl: imageUrl(row.image_id),
  status: row.status,
});

async function readItemForm(c: Context<Env>) {
  const form = await c.req.parseBody().catch(() => fail(400, 'The request could not be read.'));
  const input = parse(itemSchema, form);
  rejectSelfIdentifying(c.get('user'), input);
  const image = form.image instanceof File && form.image.size > 0 ? await cleanImage(form.image) : null;
  return { input, image };
}

const LOCKED = 'Someone has claimed this gift, so it can no longer be changed.';
const NOT_YOURS = 'You can only manage gifts that you claimed.';
const ONE_GIFT = 'You can claim one gift only. Release the one you have to pick another.';
const ALREADY_BOUGHT = "You've already bought your gift. Each person buys one.";
const PHOTO_NEEDED = 'Add a photo of the gift.';
const DUPLICATE = 'That gift is already on your wishlist.';

/** Locks the caller's own item until the transaction ends, so nobody can claim it halfway through a change. */
async function lockOwnAvailable(q: Queryable, id: string, ownerId: string) {
  const [row] = await q.query<Named & { status: Status }>('SELECT id, name, status FROM items WHERE id = $1 AND owner_id = $2 FOR UPDATE', [id, ownerId]);
  // Same answer for a missing item and someone else's, so it can't be used to probe ownership.
  if (!row) fail(404, "We couldn't find that item on your wishlist.");
  if (row.status !== 'available') fail(409, LOCKED);
  return row;
}

/** Locks the caller's account row: their own changes take turns, and an organiser can't remove them halfway through. */
async function lockSelf(q: Queryable, id: string) {
  const rows = await q.query(`SELECT id FROM users WHERE id = $1 AND removed_at IS NULL FOR NO KEY UPDATE`, [id]);
  if (!rows.length) fail(401, 'Please sign in again.');
}

/** Participant API. Responses are built field by field and never include owner, claimant or dates. */
export function participantRoutes(db: Db) {
  return new Hono<Env>()
    .get('/stats', async (c) => c.json(await getStats(db)))

    .get('/gifts', async (c) => {
      // Ordered by random id: order of submission would hint at who added what.
      const rows = await db.query<GiftRow & { mine: boolean; finalized: boolean }>(
        `SELECT i.id, i.name, i.description, i.url, i.status, g.id AS image_id,
                coalesce(i.claimed_by = $1, false) AS mine, i.finalized_at IS NOT NULL AS finalized
         FROM items i LEFT JOIN item_images g ON g.item_id = i.id
         WHERE i.owner_id <> $1 ORDER BY i.id`,
        [c.get('user').id],
      );
      const gifts: Gift[] = rows.map((row) => ({ ...common(row), claimedByMe: row.mine, finalized: row.mine && row.finalized }));
      return c.json(gifts);
    })

    .post('/gifts/:id/claim', async (c) => {
      const user = c.get('user');
      const id = c.req.param('id');
      try {
        await db.tx(async (q) => {
          // One person's claims take turns, so two clicks at once can't get them two gifts.
          await lockSelf(q, user.id);
          const [held] = await q.query<{ status: Status }>('SELECT status FROM items WHERE claimed_by = $1', [user.id]);
          if (held) fail(409, held.status === 'purchased' ? ALREADY_BOUGHT : ONE_GIFT);
          // One conditional UPDATE decides the winner. Postgres locks the row, and a second claimant then matches nothing.
          const [claimed] = await q.query<Named>(
            `UPDATE items SET status = 'claimed', claimed_by = $1, claimed_email = $2, claimed_at = now()
             WHERE id = $3 AND status = 'available' AND owner_id <> $1 RETURNING id, name`,
            [user.id, user.email, id],
          );
          if (!claimed) {
            const [item] = await q.query<{ owner_id: string }>('SELECT owner_id FROM items WHERE id = $1', [id]);
            if (!item) fail(404, 'This gift is no longer on the list.');
            if (item.owner_id === user.id) fail(403, "You can't claim a gift from your own wishlist.");
            fail(409, 'Someone else just claimed this gift. Pick another one.');
          }
          await logEvent(q, user, 'claimed', claimed);
        });
      } catch (error) {
        if (isUniqueViolation(error)) fail(409, ONE_GIFT);
        throw error;
      }
      return c.json({ ok: true });
    })

    .post('/gifts/:id/release', async (c) => {
      const user = c.get('user');
      await db.tx(async (q) => {
        const [item] = await q.query<Named>(
          `UPDATE items SET status = 'available', claimed_by = NULL, claimed_email = NULL, claimed_at = NULL
           WHERE id = $1 AND claimed_by = $2 AND status = 'claimed' RETURNING id, name`,
          [c.req.param('id'), user.id],
        );
        if (!item) fail(403, NOT_YOURS);
        await logEvent(q, user, 'released', item);
      });
      return c.json({ ok: true });
    })

    // Final for participants: only the admin can change a purchased gift back.
    .post('/gifts/:id/purchase', async (c) => {
      const user = c.get('user');
      await db.tx(async (q) => {
        const [item] = await q.query<Named>(
          `UPDATE items SET status = 'purchased', purchased_by = $1, purchased_email = $2, purchased_at = now()
           WHERE id = $3 AND claimed_by = $1 AND status = 'claimed' RETURNING id, name`,
          [user.id, user.email, c.req.param('id')],
        );
        if (!item) fail(403, NOT_YOURS);
        await logEvent(q, user, 'purchased', item);
      });
      return c.json({ ok: true });
    })

    .get('/wishlist', async (c) => {
      const rows = await db.query<GiftRow & { slot: number }>(
        `SELECT i.id, i.slot, i.name, i.description, i.url, i.status, g.id AS image_id
         FROM items i LEFT JOIN item_images g ON g.item_id = i.id WHERE i.owner_id = $1 ORDER BY i.slot`,
        [c.get('user').id],
      );
      const items: MyItem[] = rows.map((row) => ({ ...common(row), slot: row.slot }));
      return c.json(items);
    })

    .post('/wishlist', async (c) => {
      const user = c.get('user');
      const { input, image } = await readItemForm(c);
      if (!image) fail(400, PHOTO_NEEDED);
      try {
        await db.tx(async (q) => {
          // One person's submissions take turns, so a double click can't fill a slot twice.
          await lockSelf(q, user.id);
          const taken = (await q.query<{ slot: number }>('SELECT slot FROM items WHERE owner_id = $1', [user.id])).map((row) => row.slot);
          const slot = [1, 2].find((n) => !taken.includes(n));
          if (!slot) fail(409, 'Your wishlist is full. You can add two gifts at most.');
          const id = randomUUID();
          await q.query('INSERT INTO items (id, owner_id, slot, name, description, url) VALUES ($1, $2, $3, $4, $5, $6)', [
            id, user.id, slot, input.name, input.description, input.url,
          ]);
          await setImage(q, id, image);
          await logEvent(q, user, 'submitted', { id, name: input.name });
        });
      } catch (error) {
        if (isUniqueViolation(error)) fail(409, DUPLICATE);
        throw error;
      }
      return c.json({ ok: true }, 201);
    })

    .put('/wishlist/:id', async (c) => {
      const user = c.get('user');
      const { input, image } = await readItemForm(c);
      try {
        await db.tx(async (q) => {
          const item = await lockOwnAvailable(q, c.req.param('id'), user.id);
          await q.query('UPDATE items SET name = $1, description = $2, url = $3, updated_at = now() WHERE id = $4', [
            input.name, input.description, input.url, item.id,
          ]);
          if (image) await setImage(q, item.id, image);
          else if (!(await q.query('SELECT 1 FROM item_images WHERE item_id = $1', [item.id])).length) fail(400, PHOTO_NEEDED);
          await logEvent(q, user, 'edited', { id: item.id, name: input.name });
        });
      } catch (error) {
        if (isUniqueViolation(error)) fail(409, DUPLICATE);
        throw error;
      }
      return c.json({ ok: true });
    })

    .delete('/wishlist/:id', async (c) => {
      const user = c.get('user');
      await db.tx(async (q) => {
        const item = await lockOwnAvailable(q, c.req.param('id'), user.id);
        await q.query('DELETE FROM items WHERE id = $1', [item.id]);
        await logEvent(q, user, 'removed', item);
      });
      return c.json({ ok: true });
    });
}
