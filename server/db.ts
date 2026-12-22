import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Config } from './config.ts';
import { CREDENTIALS, SCHEMA } from './schema.ts';

export interface Queryable {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

export interface Db extends Queryable {
  /** Runs fn in a transaction and rolls back if it throws. */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  /** Runs several statements without parameters. */
  exec(text: string): Promise<void>;
  close(): Promise<void>;
}

/** Any Postgres server, such as Neon on Vercel. */
export async function openPostgres(url: string): Promise<Db> {
  const { default: pg } = await import('pg');
  const { attachDatabasePool } = await import('@vercel/functions');
  const pool = new pg.Pool({ connectionString: url, max: 10, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10_000 });
  // An idle connection can drop at any time. Without a listener that would crash the process.
  pool.on('error', (error) => console.error('Idle database connection failed:', error.message));
  attachDatabasePool(pool);
  return {
    query: async <T>(text: string, params?: unknown[]) => (await pool.query(text, params)).rows as T[],
    async tx(fn) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query('BEGIN');
        const result = await fn({ query: async <T>(text: string, params?: unknown[]) => (await client.query(text, params)).rows as T[] });
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch((e: Error) => (broken = e));
        throw error;
      } finally {
        client.release(broken);
      }
    },
    exec: async (text) => void (await pool.query(text)),
    close: () => pool.end(),
  };
}

/** Postgres built into the app, for running on one machine with nothing to install. */
export async function openLocal(path?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  if (path) mkdirSync(dirname(path), { recursive: true });
  const lite = await PGlite.create(path);
  return {
    query: async <T>(text: string, params?: unknown[]) => (await lite.query<T>(text, params)).rows,
    tx: (fn) => lite.transaction((t) => fn({ query: async <T>(text: string, params?: unknown[]) => (await t.query<T>(text, params)).rows })),
    exec: async (text) => void (await lite.exec(text)),
    close: () => lite.close(),
  };
}

export const openDb = (config: Config) => (config.databaseUrl ? openPostgres(config.databaseUrl) : openLocal(config.databasePath));

/** Creates the tables on first use, then applies the configured domains. */
export async function initDb(db: Db, config: Config) {
  const ready = async () => (await db.query<{ ready: boolean }>(`SELECT to_regclass('settings') IS NOT NULL AS ready`))[0]!.ready;
  if (!(await ready())) {
    try {
      // Sent as one batch, which Postgres runs as a single transaction. The lock makes simultaneous first requests queue up.
      await db.exec(`SELECT pg_advisory_xact_lock(20241225); ${SCHEMA}`);
    } catch (error) {
      if (!(await ready())) throw error;
    }
  }
  // Databases created before the one-gift rule get it here. If someone already holds two gifts the index can't be
  // added yet. The claim endpoint still refuses new ones, and the next start tries again.
  const [index] = await db.query<{ exists: boolean }>(`SELECT to_regclass('items_one_gift_each') IS NOT NULL AS exists`);
  if (!index!.exists) {
    await db.exec('CREATE UNIQUE INDEX IF NOT EXISTS items_one_gift_each ON items (claimed_by)').catch((error: Error) =>
      console.warn('Someone holds more than one gift, so the one-gift rule could not be added to the database:', error.message),
    );
  }
  const [credentials] = await db.query<{ exists: boolean }>(`SELECT to_regclass('credentials') IS NOT NULL AS exists`);
  if (!credentials!.exists) await db.exec(`SELECT pg_advisory_xact_lock(20241225); ${CREDENTIALS}`);
  // Gifts used to have a price. Older databases keep the prices they hold, but new gifts no longer need one.
  const [price] = await db.query(
    `SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('items') AND attname = 'price_cents' AND attnotnull`,
  );
  if (price) await db.exec('ALTER TABLE items ALTER COLUMN price_cents DROP NOT NULL');
  // Changes made on the Settings page stay until the configured value itself is changed. Then the new one applies.
  const domains = config.allowedDomains.join(',');
  const changed = await db.query(
    `INSERT INTO settings AS s (key, value) VALUES ('configured_allowed_domains', $1)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE s.value <> excluded.value RETURNING key`,
    [domains],
  );
  if (changed.length) {
    await db.query(`INSERT INTO settings (key, value) VALUES ('allowed_domains', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, [domains]);
  }
  // Earlier versions gave the admin role to people's own accounts. Now only the separate admin account has it.
  await db.query(`UPDATE users SET role = 'employee' WHERE role = 'admin' AND id <> $1`, [ADMIN.id]);
}

export async function getSettings(q: Queryable) {
  const rows = await q.query<{ key: string; value: string }>('SELECT key, value FROM settings');
  const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return {
    allowedDomains: (map.allowed_domains ?? '').split(',').filter(Boolean),
  };
}

/** The one admin account. Its email has no @, so it can never clash with a person's. */
export const ADMIN = { id: 'admin', email: 'admin', name: 'Admin' };

export interface Actor {
  id: string;
  email: string;
}

export async function logEvent(q: Queryable, actor: Actor, action: string, item: { id: string; name: string }, detail?: string) {
  await q.query(`INSERT INTO events (item_id, item_name, actor_id, actor_email, action, detail) VALUES ($1, $2, $3, $4, $5, $6)`, [
    item.id, item.name, actor.id, actor.email, action, detail ?? null,
  ]);
}
