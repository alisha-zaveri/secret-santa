/** Runs the app with made-up people and gifts in a throwaway database. Your real data is not touched. */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import sharp from 'sharp';
import { loadConfig } from '../server/config.ts';
import { initDb, logEvent, openLocal } from '../server/db.ts';
import { setImage } from '../server/items.ts';
import { hashPassword } from '../server/passwords.ts';

const DOMAIN = 'northpole.example';
// Empty values win over anything in .env, so the demo never reaches a real database.
const env = {
  ALLOWED_EMAIL_DOMAIN: DOMAIN,
  DATABASE_PATH: '.data/demo',
  DATABASE_URL: '',
  ADMIN_ID: 'admin',
  ADMIN_PASSWORD: 'northpole',
  EMAIL_USER: '',
  EMAIL_PASSWORD: '',
  GMAIL_USER: '',
  GMAIL_APP_PASSWORD: '',
  HOSTED: '',
  VERCEL: '',
};
rmSync(env.DATABASE_PATH, { recursive: true, force: true });
const db = await openLocal(env.DATABASE_PATH);
await initDb(db, loadConfig(env));

const people = ['Noelle Frost', 'Holly Reed', 'Jasper Lind', 'Ivy Okafor', 'Robin Castillo', 'Aspen Wu', 'Juniper Shah'].map((name) => ({
  id: randomUUID(),
  name,
  email: `${name.split(' ')[0]!.toLowerCase()}@${DOMAIN}`,
}));
for (const person of people) await db.query('INSERT INTO users (id, email, name) VALUES ($1, $2, $3)', [person.id, person.email, person.name]);
const passwordHash = await hashPassword('northpole');
for (const person of people) await db.query('INSERT INTO credentials (email, password_hash) VALUES ($1, $2)', [person.email, passwordHash]);

const art = (ground: string, shape: string) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="${ground}"/>${shape}</svg>`)).webp().toBuffer();
const mug = await art('#d9e4dc', '<ellipse cx="400" cy="410" rx="210" ry="20" fill="#b4c5b9"/><path d="M500 210h50a60 60 0 010 120h-50" fill="none" stroke="#b3202c" stroke-width="28"/><path d="M280 160h230v190a55 55 0 01-55 55H335a55 55 0 01-55-55z" fill="#b3202c"/><path d="M280 220h230v24H280z" fill="#fbf5e9"/>');
const plant = await art('#f3dfd0', '<ellipse cx="400" cy="430" rx="160" ry="16" fill="#dcc2ae"/><path d="M400 300C330 260 260 200 250 110c90 10 140 90 150 190zM400 300c0-120 60-200 150-210 10 110-60 180-150 210zM400 300c-40-90-30-170 5-240 45 70 40 160-5 240z" fill="#2c6249"/><path d="M310 290h180l-24 140H334z" fill="#c8693f"/>');

const puzzle = await art('#e6d3a8', '<path d="M220 110h150c-20 60 60 60 40 0h170v130c-60-20-60 60 0 40v130H410c20-60-60-60-40 0H220V280c60 20 60-60 0-40z" fill="#17402f"/><path d="M220 110h150c-20 60 60 60 40 0v130c-60-20-60 60 0 40H220c60 20 60-60 0-40z" fill="#d9a94e"/>');
const coffee = await art('#f3dfd0', '<ellipse cx="400" cy="430" rx="150" ry="16" fill="#dcc2ae"/><path d="M290 90h220l-80 120h-60z" fill="#fffdf9"/><path d="M365 210h70v24h-70z" fill="#c8693f"/><path d="M350 234h100l50 160q6 36-30 36H330q-36 0-30-36z" fill="#cfe0dc"/><path d="M318 330h164l18 64q6 36-30 36H330q-36 0-30-36z" fill="#5b3a26"/>');
const socks = await art('#d9e4dc', '<path d="M250 90h110v190l70 60q40 60-40 70H300q-50-10-50-70z" fill="#b3202c"/><path d="M450 90h110v190l70 60q40 60-40 70H500q-50-10-50-70z" fill="#b3202c"/><path d="M250 90h110v50H250zM450 90h110v50H450zM250 190h110v24H250zM450 190h110v24H450z" fill="#fbf5e9"/>');
const cookbook = await art('#e8d9bd', '<rect x="270" y="80" width="270" height="350" rx="14" fill="#2c6249"/><rect x="270" y="80" width="34" height="350" rx="14" fill="#17402f"/><circle cx="420" cy="230" r="74" fill="#fbf5e9"/><path d="M420 180c40 20 40 80 0 100-40-20-40-80 0-100z" fill="#c8693f"/><rect x="360" y="340" width="120" height="14" rx="7" fill="#d9a94e"/>');
const lamp = await art('#17402f', '<path d="M330 210l-120 220h380L470 210z" fill="#d9a94e" opacity=".22"/><path d="M340 100h120l50 120H290z" fill="#d9a94e"/><path d="M392 220h16v190h-16z" fill="#fbf5e9"/><path d="M320 405h160v24H320z" fill="#fbf5e9"/>');
const boardGame = await art('#f0cfc6', '<g transform="rotate(-8 400 250)"><rect x="250" y="100" width="300" height="300" rx="16" fill="#fffdf9"/><path d="M250 175h75v75h-75zM325 100h75v75h-75zM400 175h75v75h-75zM475 100h75v75h-75zM325 250h75v75h-75zM475 250h75v75h-75zM250 325h75v75h-75zM400 325h75v75h-75z" fill="#17402f"/><circle cx="362" cy="212" r="26" fill="#b3202c"/><circle cx="512" cy="362" r="26" fill="#d9a94e"/></g>');
const candles = await art('#e6d3a8', '<path d="M260 230h80v190h-80zM460 260h80v160h-80z" fill="#fbf5e9"/><path d="M360 170h80v250h-80z" fill="#c8693f"/><path d="M300 140q34 44 0 80-34-36 0-80zM400 76q34 46 0 84-34-38 0-84zM500 168q34 44 0 80-34-36 0-80z" fill="#b3202c"/>');

const gifts: [owner: number, name: string, description: string, image: Buffer, claimer?: number, bought?: boolean][] = [
  [1, 'Enamel camping mug', 'Any colour. It will mostly be used at a desk, not a campsite.', mug],
  [1, 'Puzzle, 1000 pieces', 'Something with a map or a busy city scene.', puzzle],
  [2, 'Pour-over coffee set', 'One or two cup size.', coffee, 1],
  [2, 'Wool socks', 'Size L, the thicker the better.', socks, 4, true],
  [3, 'Small potted plant', 'Hard to kill, please.', plant],
  [3, 'Cookbook for weeknight dinners', 'Vegetarian.', cookbook, 5],
  [4, 'Desk lamp with a warm bulb', '', lamp],
  [4, 'Board game for two', 'Under an hour to play.', boardGame, 3, true],
  [5, 'Beeswax candles', 'Unscented.', candles],
];
for (const [index, [owner, name, description, image, claimer, bought]] of gifts.entries()) {
  const id = randomUUID();
  const slot = gifts.slice(0, index).some(([other]) => other === owner) ? 2 : 1;
  const url = index % 2 ? null : 'https://shop.example.com/gift';
  await db.query('INSERT INTO items (id, owner_id, slot, name, description, url) VALUES ($1, $2, $3, $4, $5, $6)', [
    id, people[owner]!.id, slot, name, description, url,
  ]);
  await setImage(db, id, image);
  await logEvent(db, people[owner]!, 'submitted', { id, name });
  if (claimer === undefined) continue;
  const buyer = people[claimer]!;
  await db.query(`UPDATE items SET status = 'claimed', claimed_by = $1, claimed_email = $2, claimed_at = now() WHERE id = $3`, [buyer.id, buyer.email, id]);
  await logEvent(db, buyer, 'claimed', { id, name });
  if (!bought) continue;
  await db.query(`UPDATE items SET status = 'purchased', purchased_by = $1, purchased_email = $2, purchased_at = now() WHERE id = $3`, [buyer.id, buyer.email, id]);
  await logEvent(db, buyer, 'purchased', { id, name });
}
await db.close();

console.log(`
Demo accounts.
  Employee: holly@${DOMAIN} and password northpole
  Admin:    choose "Admin sign in", then ID admin and password northpole
`);
const next = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, ...env } });
next.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => next.kill(signal));
