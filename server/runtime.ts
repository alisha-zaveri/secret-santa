import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Me } from '../shared/types.ts';
import { createApp } from './app.ts';
import { SESSION_COOKIE } from './auth.ts';
import { loadConfig } from './config.ts';
import { getSettings, initDb, openDb } from './db.ts';
import { createMailer, type Mailer } from './mail.ts';

/** Reads the settings for each email, so fixing the email lines in .env works without a restart. */
const mailer: Mailer = {
  get sendsEmail() {
    return createMailer(loadConfig()).sendsEmail;
  },
  sendPassword: (to, password) => createMailer(loadConfig()).sendPassword(to, password),
};

async function start() {
  const config = loadConfig();
  const db = await openDb(config);
  await initDb(db, config);
  return { ...createApp(db, config, mailer), db };
}

// Kept on globalThis so live reload and separately bundled routes share one database connection.
const shared = globalThis as { santa?: ReturnType<typeof start> };

/** Starts the app on first use. A failed start is retried on the next request. */
export function getApp() {
  shared.santa ??= start().catch((error) => {
    shared.santa = undefined;
    throw error;
  });
  return shared.santa;
}

/** The signed-in person, for server components. */
export async function currentUser(): Promise<Me | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? (await getApp()).getMe(token) : null;
}

export const allowedDomains = async () => (await getSettings((await getApp()).db)).allowedDomains;

/** For participant pages: the admin account has its own area. */
export async function employeesOnly() {
  if ((await currentUser())?.role === 'admin') redirect('/admin');
}
