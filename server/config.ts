import { santaConfig } from '../santa.config.ts';

export interface EmailAccount {
  user: string;
  password: string;
  /** The outgoing mail server. Null means find it from the address. */
  host: string | null;
}

export interface Config {
  databaseUrl: string | null;
  databasePath: string;
  /** True on a public https address, false on localhost. */
  hosted: boolean;
  allowedDomains: string[];
  adminId: string;
  /** Null when it isn't set, which turns admin sign-in off. */
  adminPassword: string | null;
  budget: string;
  /** The mailbox that sends passwords. Null when it isn't set. */
  email: EmailAccount | null;
  /** Public address for the link in emails. Vercel provides it. */
  siteUrl: string | null;
}

const MIN_PASSWORD = 8;

type Environment = Record<string, string | undefined>;

/** Earlier versions called these GMAIL_USER and GMAIL_APP_PASSWORD, which still work. */
function readEmail(env: Environment): EmailAccount | null {
  const user = (env.EMAIL_USER || env.GMAIL_USER || '').trim();
  const password = (env.EMAIL_PASSWORD || env.GMAIL_APP_PASSWORD || '').trim();
  if (!user || !password) return null;
  // Google shows app passwords as four groups of four letters. The spaces aren't part of the password.
  const grouped = /^([a-z]{4}\s){3}[a-z]{4}$/i.test(password);
  return { user, password: grouped ? password.replace(/\s/g, '') : password, host: env.EMAIL_HOST?.trim() || null };
}

const isHosted = (env: Environment) => env.VERCEL === '1' || env.HOSTED === '1';

/** Settings that still need attention, worded for the setup page. */
export function missingSettings(env: Environment = process.env): string[] {
  if (!isHosted(env)) return [];
  const missing: string[] = [];
  if (!env.DATABASE_URL?.trim()) missing.push('DATABASE_URL');
  if ((env.ADMIN_PASSWORD?.length ?? 0) < MIN_PASSWORD) missing.push('ADMIN_PASSWORD');
  if (!readEmail(env)) missing.push('EMAIL_USER', 'EMAIL_PASSWORD');
  return missing;
}

const list = (value: string | undefined, fallback: string[]) =>
  (value?.trim() ? value.split(',') : fallback).map((part) => part.trim().toLowerCase()).filter(Boolean);

export function loadConfig(env: Environment = process.env): Config {
  const missing = missingSettings(env);
  if (missing.length) throw new Error(`Missing settings: ${missing.join(', ')}. See the README.`);
  return {
    databaseUrl: env.DATABASE_URL || null,
    databasePath: env.DATABASE_PATH || '.data/santa',
    hosted: isHosted(env),
    allowedDomains: list(env.ALLOWED_EMAIL_DOMAIN, santaConfig.allowedDomains),
    adminId: env.ADMIN_ID?.trim() || santaConfig.adminId,
    adminPassword: (env.ADMIN_PASSWORD?.length ?? 0) >= MIN_PASSWORD ? env.ADMIN_PASSWORD! : null,
    budget: santaConfig.budget,
    email: readEmail(env),
    siteUrl: env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : null,
  };
}
