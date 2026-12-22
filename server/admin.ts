import { Hono } from 'hono';
import { z } from 'zod';
import type { ActivityEvent, AdminItem, AdminOverview, Participant, ParticipantDetail, Person, Status } from '../shared/types.ts';
import { getSettings, logEvent, type Db, type Queryable } from './db.ts';
import { fail, parse, readJson, type Env } from './http.ts';
import { imageUrl, isUniqueViolation, itemSchema, setImage } from './items.ts';
import { getStats } from './participant.ts';

type Row = Record<string, string | number | Date | null>;

const date = (value: Row[string] | undefined) => (value instanceof Date ? value.toISOString() : null);

const person = (row: Row, prefix: string): Person | null =>
  row[`${prefix}_id`]
    ? { id: String(row[`${prefix}_id`]), name: row[`${prefix}_name`] as string | null, email: String(row[`${prefix}_email`]) }
    : null;

const toItem = (row: Row): AdminItem => ({
  id: String(row.id),
  name: String(row.name),
  description: String(row.description),
  url: row.url as string | null,
  imageUrl: imageUrl(row.image_id as string | null),
  status: row.status as Status,
  owner: person(row, 'owner')!,
  claimedBy: person(row, 'claimer'),
  claimedAt: date(row.claimed_at),
  purchasedBy: person(row, 'buyer'),
  purchasedAt: date(row.purchased_at),
  finalizedAt: date(row.finalized_at),
  createdAt: date(row.created_at)!,
});

const toPerson = (row: Row) => ({ ...row, registeredAt: date(row.registeredAt), removedAt: date(row.removedAt) }) as unknown as Participant;
const toEvent = (row: Row) => ({ ...row, at: date(row.at) }) as unknown as ActivityEvent;

const ITEMS = `
  SELECT i.id, i.name, i.description, i.url, i.status, i.claimed_at, i.purchased_at, i.finalized_at, i.created_at,
         g.id AS image_id,
         o.id AS owner_id, o.name AS owner_name, o.email AS owner_email,
         i.claimed_by AS claimer_id, cl.name AS claimer_name, i.claimed_email AS claimer_email,
         i.purchased_by AS buyer_id, b.name AS buyer_name, i.purchased_email AS buyer_email
  FROM items i
  JOIN users o ON o.id = i.owner_id
  LEFT JOIN users cl ON cl.id = i.claimed_by
  LEFT JOIN users b ON b.id = i.purchased_by
  LEFT JOIN item_images g ON g.item_id = i.id`;

const PEOPLE = `
  SELECT p.id, p.name, p.email, p.role, p.registered_at AS "registeredAt", p.removed_at AS "removedAt",
         (SELECT count(*)::int FROM items WHERE owner_id = p.id) AS "itemCount",
         (SELECT count(*)::int FROM items WHERE claimed_by = p.id) AS "claimCount",
         (SELECT count(*)::int FROM items WHERE claimed_by = p.id AND status = 'purchased') AS "purchasedCount"
  FROM participants p`;

const EVENTS = `SELECT id, action, item_name AS "itemName", actor_email AS "actorEmail", detail, at FROM events`;

/** Locks an item until the transaction ends, then reads it with its people. */
async function lockItem(q: Queryable, id: string): Promise<AdminItem> {
  await q.query('SELECT id FROM items WHERE id = $1 FOR UPDATE', [id]);
  const [row] = await q.query<Row>(`${ITEMS} WHERE i.id = $1`, [id]);
  if (!row) fail(404, 'This gift no longer exists.');
  return toItem(row);
}

/** Organiser API. The app mounts it behind requireAdmin. */
export function adminRoutes(db: Db) {
  const listItems = async (where: string, params: unknown[] = []) => (await db.query<Row>(`${ITEMS} ${where}`, params)).map(toItem);
  const listEvents = async (where: string, params: unknown[]) => (await db.query<Row>(`${EVENTS} ${where}`, params)).map(toEvent);
  const listPeople = async () =>
    (await db.query<Row>(`${PEOPLE} ORDER BY p.removed_at IS NOT NULL, lower(coalesce(p.name, p.email))`)).map(toPerson);

  async function getPerson(q: Queryable, id: string): Promise<Participant> {
    const [row] = await q.query<Row>(`${PEOPLE} WHERE p.id = $1`, [id]);
    if (!row) fail(404, 'This participant no longer exists.');
    return toPerson(row);
  }

  return new Hono<Env>()
    .get('/overview', async (c) => {
      const [stats, everyone] = await Promise.all([getStats(db), listPeople()]);
      const withItems = (n: number) => everyone.filter((p) => !p.removedAt && p.itemCount === n);
      const overview: AdminOverview = {
        ...stats,
        submittedNone: withItems(0).length,
        submittedOne: withItems(1).length,
        submittedTwo: withItems(2).length,
        waitingOn: withItems(0).map(({ id, name, email }) => ({ id, name, email })),
      };
      return c.json(overview);
    })

    .get('/items', async (c) => c.json(await listItems('ORDER BY i.created_at DESC')))

    .get('/items/:id/history', async (c) => c.json(await listEvents('WHERE item_id = $1 ORDER BY id DESC', [c.req.param('id')])))

    .put('/items/:id', async (c) => {
      const input = parse(itemSchema.extend({ removeImage: z.boolean().default(false) }), await readJson(c));
      try {
        await db.tx(async (q) => {
          const item = await lockItem(q, c.req.param('id'));
          await q.query('UPDATE items SET name = $1, description = $2, url = $3, updated_at = now() WHERE id = $4', [
            input.name, input.description, input.url, item.id,
          ]);
          if (input.removeImage) await setImage(q, item.id, null);
          await logEvent(q, c.get('user'), 'edited by organiser', { id: item.id, name: input.name });
        });
      } catch (error) {
        if (isUniqueViolation(error)) fail(409, 'This person already has a gift with that name.');
        throw error;
      }
      return c.json({ ok: true });
    })

    .post('/items/:id/status', async (c) => {
      const input = parse(
        z.object({ status: z.enum(['available', 'claimed', 'purchased']), claimantId: z.string().nullish() }),
        await readJson(c),
      );
      const admin = c.get('user');
      try {
        await db.tx(async (q) => {
          const item = await lockItem(q, c.req.param('id'));
          if (item.finalizedAt) fail(409, 'This gift is finalised. Reopen it before changing its status.');

          let claimant: Person | null = null;
          if (input.status !== 'available') {
            const id = input.claimantId ?? item.claimedBy?.id;
            if (!id) fail(400, 'Choose who is buying this gift.');
            if (id === item.owner.id) fail(400, "The wishlist owner can't claim their own gift.");
            const unchanged = id === item.claimedBy?.id;
            const [row] = await q.query<Person>(`SELECT id, name, email FROM users WHERE id = $1 AND role = 'employee' AND (removed_at IS NULL OR $2)`, [id, unchanged]);
            if (!row) fail(400, 'Choose an active participant.');
            claimant = row;
          }
          const sameClaimant = claimant?.id === item.claimedBy?.id;
          const keepPurchase = input.status === 'purchased' && item.status === 'purchased' && sameClaimant;
          const buyer = input.status !== 'purchased' ? null : keepPurchase ? item.purchasedBy : admin;
          const now = new Date().toISOString();
          await q.query(
            `UPDATE items SET status = $1, claimed_by = $2, claimed_email = $3, claimed_at = $4,
                              purchased_by = $5, purchased_email = $6, purchased_at = $7 WHERE id = $8`,
            [
              input.status,
              claimant?.id ?? null,
              claimant?.email ?? null,
              claimant ? (sameClaimant ? item.claimedAt : now) : null,
              buyer?.id ?? null,
              buyer?.email ?? null,
              buyer ? (keepPurchase ? item.purchasedAt : now) : null,
              item.id,
            ],
          );
          await logEvent(q, admin, `set to ${input.status} by organiser`, item, claimant ? `Claimant: ${claimant.email}` : undefined);
        });
      } catch (error) {
        if (isUniqueViolation(error)) fail(409, 'This person already has a gift to buy. Each person can have one.');
        throw error;
      }
      return c.json({ ok: true });
    })

    .post('/items/:id/finalize', async (c) => {
      const { finalized } = parse(z.object({ finalized: z.boolean() }), await readJson(c));
      await db.tx(async (q) => {
        const item = await lockItem(q, c.req.param('id'));
        if (item.status !== 'purchased') fail(409, 'Only purchased gifts can be finalised.');
        await q.query(`UPDATE items SET finalized_at = ${finalized ? 'now()' : 'NULL'} WHERE id = $1`, [item.id]);
        await logEvent(q, c.get('user'), finalized ? 'finalised' : 'reopened', item);
      });
      return c.json({ ok: true });
    })

    .delete('/items/:id', async (c) => {
      await db.tx(async (q) => {
        const item = await lockItem(q, c.req.param('id'));
        await q.query('DELETE FROM items WHERE id = $1', [item.id]);
        await logEvent(q, c.get('user'), 'removed by organiser', item, `Owner: ${item.owner.email}`);
      });
      return c.json({ ok: true });
    })

    .get('/participants', async (c) => c.json(await listPeople()))

    .get('/participants/:id', async (c) => {
      const participant = await getPerson(db, c.req.param('id'));
      const [items, claims, activity] = await Promise.all([
        listItems('WHERE i.owner_id = $1 ORDER BY i.slot', [participant.id]),
        listItems('WHERE i.claimed_by = $1 ORDER BY i.claimed_at', [participant.id]),
        listEvents('WHERE actor_id = $1 ORDER BY id DESC LIMIT 50', [participant.id]),
      ]);
      const detail: ParticipantDetail = { participant, items, claims, activity };
      return c.json(detail);
    })

    /**
     * Removing someone signs them out, deletes their wishlist and frees gifts they had only claimed.
     * Gifts they already bought stay purchased. The account row stays so the audit trail reads correctly.
     */
    .delete('/participants/:id', async (c) => {
      const admin = c.get('user');
      await db.tx(async (q) => {
        await q.query('SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE', [c.req.param('id')]);
        const target = await getPerson(q, c.req.param('id'));
        if (target.removedAt) return;
        type Named = { id: string; name: string };
        const owned = await q.query<Named>('DELETE FROM items WHERE owner_id = $1 RETURNING id, name', [target.id]);
        const freed = await q.query<Named>(
          `UPDATE items SET status = 'available', claimed_by = NULL, claimed_email = NULL, claimed_at = NULL
           WHERE claimed_by = $1 AND status = 'claimed' RETURNING id, name`,
          [target.id],
        );
        for (const item of owned) await logEvent(q, admin, 'removed with participant', item, target.email);
        for (const item of freed) await logEvent(q, admin, 'released with participant', item, target.email);
        await q.query('DELETE FROM sessions WHERE user_id = $1', [target.id]);
        await q.query('UPDATE users SET removed_at = now() WHERE id = $1', [target.id]);
      });
      return c.json({ ok: true });
    })

    .post('/participants/:id/restore', async (c) => {
      const target = await getPerson(db, c.req.param('id'));
      await db.query('UPDATE users SET removed_at = NULL WHERE id = $1', [target.id]);
      return c.json({ ok: true });
    })

    .get('/settings', async (c) => c.json(await getSettings(db)))

    .put('/settings', async (c) => {
      const domain = z
        .string()
        .trim()
        .toLowerCase()
        .transform((value) => value.replace(/^@/, ''))
        .pipe(z.string().regex(/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/, 'Enter a domain such as company.com.'));
      const input = parse(z.object({ allowedDomains: z.array(domain).min(1, 'Enter at least one domain.').max(20) }), await readJson(c));
      await db.query(`UPDATE settings SET value = $1 WHERE key = 'allowed_domains'`, [[...new Set(input.allowedDomains)].join(',')]);
      return c.json(await getSettings(db));
    });
}
