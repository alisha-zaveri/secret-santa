import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Queryable } from './db.ts';
import { fail, type SessionUser } from './http.ts';

/** Query parameters that track the sharer. Some, like affiliate tags, could identify them. */
const TRACKING = /^(utm_.*|gclid|fbclid|igsh(id)?|mc_[ce]id|msclkid|tag|ref|ref_|referrer|smid|share.*|linkcode|ascsubtag|_encoding|psc|si)$/i;
const PERSONAL_LIST = /\/(hz\/wishlist|gp\/registry|registry|registries|wishlists?)(\/|$)/i;

export const itemSchema = z.object({
  name: z.string({ error: 'Give the gift a name.' }).trim().min(1, 'Give the gift a name.').max(80, 'Keep the name under 80 characters.'),
  description: z.string().trim().max(500, 'Keep the description under 500 characters.').default(''),
  url: z
    .string()
    .trim()
    .max(2000, 'That link is too long.')
    .default('')
    .transform((value, ctx) => {
      if (!value) return null;
      const text = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
      const url = URL.canParse(text) ? new URL(text) : null;
      if (!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) {
        ctx.addIssue({ code: 'custom', message: 'Enter a full web link, such as https://shop.com/product.' });
        return z.NEVER;
      }
      if (PERSONAL_LIST.test(url.pathname)) {
        ctx.addIssue({ code: 'custom', message: 'Link to the product itself. A personal wishlist or registry link would show who you are.' });
        return z.NEVER;
      }
      url.username = url.password = '';
      for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
      return url.toString();
    }),
});

export type ItemInput = z.output<typeof itemSchema>;

export function rejectSelfIdentifying(user: SessionUser, input: ItemInput) {
  const text = `${input.name} ${input.description} ${input.url ?? ''}`.toLowerCase();
  const name = user.name?.toLowerCase() ?? '';
  if (text.includes(user.email) || (name.includes(' ') && text.includes(name))) {
    fail(400, 'Leave out your name and email. Your wishlist is anonymous.');
  }
}

/** Vercel rejects requests over 4.5 MB. The form shrinks photos before sending, so this is rarely reached. */
export const MAX_UPLOAD = 4 * 1024 * 1024;

/** Re-encodes the photo, which drops EXIF data such as location, camera owner and original date. */
export async function cleanImage(file: File): Promise<Uint8Array> {
  if (file.size > MAX_UPLOAD) fail(413, 'That image is too large. Try a smaller one.');
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 });
    const { format } = await image.metadata();
    if (!['jpeg', 'png', 'webp', 'gif', 'heif'].includes(format ?? '')) throw new Error('unsupported');
    return await image
      .rotate()
      .resize(1000, 1000, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    fail(400, "We couldn't read that image. Try a JPG, PNG or WebP file.");
  }
}

export async function setImage(q: Queryable, itemId: string, data: Uint8Array | null) {
  await q.query('DELETE FROM item_images WHERE item_id = $1', [itemId]);
  if (data) await q.query('INSERT INTO item_images (id, item_id, data) VALUES ($1, $2, $3)', [randomUUID(), itemId, data]);
}

export const imageUrl = (id: string | null) => (id ? `/api/images/${id}` : null);

export function isUniqueViolation(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === '23505';
}
