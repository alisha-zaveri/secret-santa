import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import type { Me, SignInStep } from '../shared/types.ts';
import type { Config } from './config.ts';
import { MailLoginError, type Mailer } from './mail.ts';
import { createPassword, hashPassword, passwordMatches } from './passwords.ts';
import { ADMIN, getSettings, type Db, type Queryable } from './db.ts';
import { fail, parse, readJson, type Env, type SessionUser } from './http.ts';

const MINUTE = 60_000;
const SESSION_TTL = 14 * 24 * 60 * MINUTE;
export const SESSION_COOKIE = 'santa_session';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const fromNow = (ms: number) => new Date(Date.now() + ms);

/**
 * One mailbox, one account: case is ignored and "+tag" is dropped, because
 * sam+1@company.com and sam@company.com reach the same person.
 */
export function normalizeEmail(input: string) {
  const [local = '', domain = ''] = input.trim().toLowerCase().split('@');
  return `${local.split('+')[0]}@${domain}`;
}

const emailSchema = z
  .string({ error: 'Enter your company email address.' })
  .trim()
  .max(200)
  .pipe(z.email('Enter a valid email address.'))
  .transform(normalizeEmail)
  .pipe(z.email('Enter a valid email address.'));

const domainOf = (email: string) => email.split('@')[1] ?? '';

export type Auth = ReturnType<typeof createAuth>;

/** Compares hashes, which keeps the lengths equal as timingSafeEqual needs. */
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

const ADMIN_PREFIX = 'admin.';
const WRONG = "That password doesn't match this email.";
const REMOVED = 'Your account was removed from this exchange. Please contact the organiser.';

export function createAuth(db: Db, config: Config, mailer: Mailer) {
  /** Admin sessions are tied to the ID and password, so changing either one signs the admin out everywhere. */
  const hashToken = (token: string) => sha256(token.startsWith(ADMIN_PREFIX) ? `${token}:${config.adminId}:${config.adminPassword}` : token);

  /** Counted in the database, because each request on Vercel may reach a different server. */
  async function limit(key: string, max: number, message: string) {
    const [hit] = await db.query<{ count: number }>(
      `INSERT INTO rate_limits AS r (key, count, reset_at) VALUES ($1, 1, $2)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN r.reset_at < now() THEN 1 ELSE r.count + 1 END,
         reset_at = CASE WHEN r.reset_at < now() THEN excluded.reset_at ELSE r.reset_at END
       RETURNING count`,
      [key, fromNow(15 * MINUTE)],
    );
    if (hit!.count > max) fail(429, message);
  }

  /** The signed-in person, or null. Sessions from before passwords existed don't count, since nobody proved who they were.  Role, removal and allowed domain are checked every time, so changes apply at once. */
  async function getUser(token: string | undefined): Promise<SessionUser | null> {
    if (!token) return null;
    const [row] = await db.query<SessionUser & { domains: string }>(
      `SELECT u.id, u.email, u.name, u.role,
              (SELECT value FROM settings WHERE key = 'allowed_domains') AS domains
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND u.removed_at IS NULL
         AND (u.role = 'admin' OR EXISTS (SELECT 1 FROM credentials k WHERE k.email = u.email AND k.password_hash IS NOT NULL))`,
      [hashToken(token)],
    );
    if (!row || (row.role !== 'admin' && !row.domains.split(',').includes(domainOf(row.email)))) return null;
    return { id: row.id, email: row.email, name: row.name, role: row.role };
  }

  async function getMe(token: string | undefined): Promise<Me | null> {
    const user = await getUser(token);
    return user && { email: user.email, name: user.name, role: user.role, budget: config.budget };
  }

  const requireUser: MiddlewareHandler<Env> = async (c, next) => {
    const user = await getUser(getCookie(c, SESSION_COOKIE));
    if (!user) fail(401, 'Please sign in again.');
    c.set('user', user);
    await next();
  };

  const requireNamed: MiddlewareHandler<Env> = async (c, next) => {
    if (!c.get('user').name) fail(403, 'Add your name to finish signing up.');
    await next();
  };

  const requireAdmin: MiddlewareHandler<Env> = async (c, next) => {
    if (c.get('user').role !== 'admin') fail(403, 'Only the admin can do this.');
    await next();
  };

  /** The admin account sees everything, so it can't take part. Admins join with their own email for that. */
  const requireEmployee: MiddlewareHandler<Env> = async (c, next) => {
    if (c.get('user').role !== 'employee') fail(403, 'Join with your company email to take part.');
    await next();
  };

  // Vercel sets this header itself and drops any value the visitor sent.
  const addressOf = (c: Context) => sha256((config.hosted && c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()) || 'local');

  async function startSession(c: Context, q: Queryable, userId: string, prefix = '') {
    const token = prefix + randomBytes(32).toString('base64url');
    await q.query('DELETE FROM sessions WHERE expires_at < now()');
    await q.query('DELETE FROM rate_limits WHERE reset_at < now()');
    await q.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [hashToken(token), userId, fromNow(SESSION_TTL)]);
    setCookie(c, SESSION_COOKIE, token, { httpOnly: true, sameSite: 'Lax', secure: config.hosted, path: '/', maxAge: SESSION_TTL / 1000 });
    return token;
  }

  /** Stops anyone outside the allowed domains, and people the admin removed. */
  async function readEmail(c: Context) {
    // Offices share one address, so the limit is generous.
    await limit(`email:${addressOf(c)}`, 300, 'Too many attempts from this network. Please try again in a few minutes.');
    const { email } = parse(z.object({ email: emailSchema }), await readJson(c));
    const { allowedDomains } = await getSettings(db);
    if (!allowedDomains.includes(domainOf(email))) {
      const domains = new Intl.ListFormat('en', { type: 'disjunction' }).format(allowedDomains.map((domain) => `@${domain}`));
      fail(403, `Use your company email. It ends with ${domains}.`);
    }
    const [removed] = await db.query('SELECT 1 FROM users WHERE email = $1 AND removed_at IS NOT NULL', [email]);
    if (removed) fail(403, REMOVED);
    return email;
  }

  /** Runs undo if no email went out, so the person can simply try again. Only emails that were sent count towards the limit. */
  async function deliver(email: string, password: string, undo: () => Promise<unknown>) {
    const key = `sent:${email}`;
    try {
      await limit(key, 4, 'We have sent you several passwords already. Check your inbox and spam folder, or try again in 15 minutes.');
    } catch (error) {
      await undo();
      throw error;
    }
    try {
      await mailer.sendPassword(email, password);
    } catch (error) {
      await undo();
      await db.query('UPDATE rate_limits SET count = count - 1 WHERE key = $1', [key]);
      console.error(`\nNo password email was sent. ${(error as Error).message}\n`);
      fail(502, error instanceof MailLoginError
        ? "No email was sent, because the organiser's email account didn't accept the login. Please tell the organiser."
        : "We couldn't send the email. Please try again in a moment, or tell the organiser.");
    }
  }

  const sent = (): SignInStep => ({ step: 'sent', byEmail: mailer.sendsEmail });

  const routes = new Hono<Env>()
    /** First step for everyone. New people are emailed a password, and people who have one are asked for it. */
    .post('/start', async (c) => {
      const email = await readEmail(c);
      const password = createPassword();
      const hash = await hashPassword(password);
      // Only one of several simultaneous requests inserts the row, so only one email goes out.
      const added = await db.query('INSERT INTO credentials (email, pending_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING email', [email, hash]);
      if (!added.length) return c.json<SignInStep>({ step: 'password' });
      await deliver(email, password, () => db.query('DELETE FROM credentials WHERE email = $1 AND pending_hash = $2 AND password_hash IS NULL', [email, hash]));
      return c.json(sent());
    })

    /** Emails another password. The current one works until the new one is used. */
    .post('/forgot', async (c) => {
      const email = await readEmail(c);
      const password = createPassword();
      const hash = await hashPassword(password);
      const [before] = await db.query<{ pending_hash: string | null }>('SELECT pending_hash FROM credentials WHERE email = $1', [email]);
      if (!before) fail(404, 'Enter your email on the first step to get a password.');
      await db.query('UPDATE credentials SET pending_hash = $2 WHERE email = $1', [email, hash]);
      await deliver(email, password, () => db.query('UPDATE credentials SET pending_hash = $3 WHERE email = $1 AND pending_hash = $2', [email, hash, before.pending_hash]));
      await db.query('DELETE FROM rate_limits WHERE key = $1', [`login:${email}`]);
      return c.json(sent());
    })

    .post('/login', async (c) => {
      const body = await readJson(c);
      const { email, password } = parse(z.object({ email: emailSchema, password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200) }), body);
      const { allowedDomains } = await getSettings(db);
      if (!allowedDomains.includes(domainOf(email))) fail(403, WRONG);
      const key = `login:${email}`;
      await limit(key, 10, 'Too many wrong attempts. Use “Forgot password” to get a new one, or try again in 15 minutes.');
      const [known] = await db.query<{ password_hash: string | null; pending_hash: string | null }>('SELECT password_hash, pending_hash FROM credentials WHERE email = $1', [email]);
      const isCurrent = await passwordMatches(password, known?.password_hash ?? null);
      if (!isCurrent && !(await passwordMatches(password, known?.pending_hash ?? null))) fail(403, WRONG);

      const token = await db.tx(async (q) => {
        // The no-op update makes RETURNING work for people who already joined.
        const [account] = await q.query<{ id: string; removed_at: Date | null }>(
          `INSERT INTO users (id, email) VALUES ($1, $2)
           ON CONFLICT (email) DO UPDATE SET email = excluded.email RETURNING id, removed_at`,
          [randomUUID(), email],
        );
        if (account!.removed_at) fail(403, REMOVED);
        if (!isCurrent) {
          // First use of an emailed password: it replaces the old one and signs out anyone who was using that.
          const switched = await q.query('UPDATE credentials SET password_hash = pending_hash, pending_hash = NULL WHERE email = $1 AND pending_hash = $2 RETURNING email', [email, known!.pending_hash]);
          if (!switched.length) fail(403, WRONG);
          await q.query('DELETE FROM sessions WHERE user_id = $1', [account!.id]);
        }
        await q.query('DELETE FROM rate_limits WHERE key = $1', [key]);
        return startSession(c, q, account!.id);
      });
      return c.json(await getMe(token));
    })

    .post('/admin', async (c) => {
      const { id, password } = parse(
        z.object({ id: z.string({ error: 'Enter the admin ID.' }).trim().max(200), password: z.string({ error: 'Enter the password.' }).max(200) }),
        await readJson(c),
      );
      if (!config.adminPassword) fail(503, 'Admin sign-in is off. Set ADMIN_ID and ADMIN_PASSWORD (at least 8 characters) in .env, then restart the app.');
      const key = `admin:${addressOf(c)}`;
      await limit(key, 10, 'Too many wrong attempts. Please try again in 15 minutes.');
      const idMatches = same(id.toLowerCase(), config.adminId.toLowerCase());
      if (!same(password, config.adminPassword) || !idMatches) fail(403, "That ID and password don't match.");
      const token = await db.tx(async (q) => {
        await q.query('DELETE FROM rate_limits WHERE key = $1', [key]);
        await q.query(`INSERT INTO users (id, email, name, role) VALUES ($1, $2, $3, 'admin') ON CONFLICT (id) DO NOTHING`, [ADMIN.id, ADMIN.email, ADMIN.name]);
        return startSession(c, q, ADMIN.id, ADMIN_PREFIX);
      });
      return c.json(await getMe(token));
    })

    .post('/logout', async (c) => {
      const token = getCookie(c, SESSION_COOKIE);
      if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
      deleteCookie(c, SESSION_COOKIE, { path: '/', secure: config.hosted });
      return c.json({ ok: true });
    })

    .put('/me', requireUser, async (c) => {
      const schema = z.object({
        name: z.string({ error: 'Enter your name.' }).trim().min(2, 'Enter your full name.').max(80, 'That name is too long.'),
      });
      const { name } = parse(schema, await readJson(c));
      await db.query('UPDATE users SET name = $1 WHERE id = $2', [name, c.get('user').id]);
      return c.json({ ok: true });
    });

  return { routes, getMe, requireUser, requireNamed, requireAdmin, requireEmployee };
}
