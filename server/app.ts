import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { adminRoutes } from './admin.ts';
import { createAuth } from './auth.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { fail, sameOrigin, type Env } from './http.ts';
import { MAX_UPLOAD } from './items.ts';
import type { Mailer } from './mail.ts';
import { participantRoutes } from './participant.ts';

/** The whole API, served by app/api/[[...route]]/route.ts. */
export function createApp(db: Db, config: Config, mailer: Mailer) {
  const auth = createAuth(db, config, mailer);
  const api = new Hono<Env>().basePath('/api');

  api.use(async (c, next) => {
    await next();
    if (!c.res.headers.has('cache-control')) c.res.headers.set('cache-control', 'private, no-store');
  });
  api.use(sameOrigin());
  api.use(bodyLimit({ maxSize: MAX_UPLOAD + 100_000, onError: () => fail(413, 'That image is too large. Try a smaller one.') }));
  api.route('/auth', auth.routes);

  // Everything registered below needs a signed-in, named user.
  api.use(auth.requireUser, auth.requireNamed);
  api.get('/images/:id', async (c) => {
    const [row] = await db.query<{ data: Uint8Array }>('SELECT data FROM item_images WHERE id = $1', [c.req.param('id')]);
    if (!row) fail(404, 'Image not found.');
    return c.body(new Uint8Array(row.data), 200, { 'content-type': 'image/webp', 'cache-control': 'private, max-age=86400, immutable' });
  });
  api.use('/admin/*', auth.requireAdmin);
  api.route('/admin', adminRoutes(db));
  api.use(auth.requireEmployee);
  api.route('/', participantRoutes(db));
  api.all('*', () => fail(404, 'Not found.'));

  api.onError((error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    console.error(error);
    return c.json({ error: 'Something went wrong on our side. Please try again.' }, 500);
  });
  return { api, getMe: auth.getMe };
}
