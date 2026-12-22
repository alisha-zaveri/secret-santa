import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, before, beforeEach, test } from 'node:test';
import sharp from 'sharp';
import type { AdminItem, Gift, MyItem, Participant } from '../shared/types.ts';
import { createApp } from '../server/app.ts';
import { loadConfig } from '../server/config.ts';
import { explainRefusal, serverFor, type Mailer } from '../server/mail.ts';
import { initDb, openLocal, openPostgres, type Db } from '../server/db.ts';

// Uses the built-in database. Set TEST_DATABASE_URL to an EMPTY Postgres database to test against a real server: it gets wiped.

const config = loadConfig({ ALLOWED_EMAIL_DOMAIN: 'acme.com,acme.dev', ADMIN_ID: 'boss', ADMIN_PASSWORD: 'open sesame' });
let db: Db;
/** Stands in for Gmail: remembers the last password sent to each address. */
const inbox = new Map<string, string>();
let mailCount = 0;
let mailWorks = true;
const mailer: Mailer = {
  sendsEmail: true,
  sendPassword: async (to, password) => {
    if (!mailWorks) throw new Error('no connection');
    mailCount++;
    inbox.set(to, password);
  },
};
let app: ReturnType<typeof createApp>['api'];

before(async () => {
  db = process.env.TEST_DATABASE_URL ? await openPostgres(process.env.TEST_DATABASE_URL) : await openLocal();
});
after(() => db.close());

beforeEach(async () => {
  inbox.clear();
  mailCount = 0;
  mailWorks = true;
  await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  // Several servers starting at once must not trip over each other.
  await Promise.all([initDb(db, config), initDb(db, config), initDb(db, config)]);
  app = createApp(db, config, mailer).api;
});

type Client = Awaited<ReturnType<typeof signIn>>;

const request = (path: string, method = 'GET', body?: unknown, cookie = '') =>
  app.request(`/api${path}`, {
    method,
    headers: { cookie, ...(body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}) },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });

const logIn = (email: string, password: string) => request('/auth/login', 'POST', { email, password });

async function signIn(email: string, name: string | null = `Name Of ${email.split('@')[0]}`) {
  if (!inbox.has(email)) assert.equal((await request('/auth/start', 'POST', { email })).status, 200);
  const res = await logIn(email, inbox.get(email)!);
  assert.equal(res.status, 200);
  const client = clientFrom(res);
  if (name) await client.call('/auth/me', 'PUT', { name });
  return client;
}

function clientFrom(res: Response) {
  const cookie = res.headers.get('set-cookie')!.split(';')[0]!;
  const call = (path: string, method?: string, body?: unknown) => request(path, method, body, cookie);
  return { call, get: async <T>(path: string) => (await (await call(path)).json()) as T };
}

async function signInAdmin(password = 'open sesame') {
  const res = await request('/auth/admin', 'POST', { id: 'boss', password });
  assert.equal(res.status, 200);
  return clientFrom(res);
}

function form(fields: Record<string, string | Blob>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}
const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'green' } }).png().toBuffer();
const photo = () => new File([new Uint8Array(png)], 'gift.png', { type: 'image/png' });
const addItem = (user: Client, name: string, extra = {}) => user.call('/wishlist', 'POST', form({ name, image: photo(), ...extra }));
const onlyGift = async (user: Client) => (await user.get<Gift[]>('/gifts'))[0]!;

test('only approved domains can join, and one mailbox is one account', async () => {
  for (const email of ['a@gmail.com', 'a@acme.com.evil.com', 'a@sub.acme.com', 'nope', '@acme.com', '']) {
    assert.notEqual((await request('/auth/start', 'POST', { email })).status, 200, email);
  }
  await signIn('ann@acme.com');
  await signIn('zed@acme.dev');
  assert.equal((await request('/auth/start', 'POST', { email: 'ANN+second@Acme.com' })).status, 200);
  assert.equal(mailCount, 2);
  assert.equal((await logIn('ANN+second@Acme.com', inbox.get('ann@acme.com')!)).status, 200);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM users'))[0]!.n, 2);
});

test('new people are emailed a password, and known people are asked for it', async () => {
  const start = async () => (await (await request('/auth/start', 'POST', { email: 'ann@acme.com' })).json()) as { step: string };
  const steps = await Promise.all([start(), start(), start()]);
  assert.deepEqual(steps.map((s) => s.step).sort(), ['password', 'password', 'sent'], 'simultaneous requests send one email');
  assert.equal(mailCount, 1);
  const password = inbox.get('ann@acme.com')!;
  assert.match(password, /^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM users'))[0]!.n, 0, 'not a participant until they sign in');

  for (const wrong of ['', 'guess', `${password}A`, 'null']) assert.notEqual((await logIn('ann@acme.com', wrong)).status, 200);
  assert.equal((await logIn('bob@acme.com', password)).status, 403, "someone else's password");
  assert.equal((await logIn('ann@acme.com', ` ${password.toLowerCase().replaceAll('-', '')} `)).status, 200, 'typed by hand');
  assert.equal((await logIn('ann@acme.com', password)).status, 200, 'the same password keeps working');
  assert.equal((await start()).step, 'password');
  assert.equal(mailCount, 1);
  const stored = JSON.stringify(await db.query('SELECT * FROM credentials'));
  assert.ok(!stored.includes(password) && !stored.includes(password.replaceAll('-', '')));
});

test('a reset changes nothing until the new password is used', async () => {
  const ann = await signIn('ann@acme.com');
  const old = inbox.get('ann@acme.com')!;
  assert.equal((await request('/auth/forgot', 'POST', { email: 'ann@acme.com' })).status, 200);
  const fresh = inbox.get('ann@acme.com')!;
  assert.notEqual(fresh, old);
  assert.equal((await ann.call('/gifts')).status, 200, 'still signed in');
  assert.equal((await logIn('ann@acme.com', old)).status, 200);
  assert.equal((await logIn('ann@acme.com', fresh)).status, 200);
  assert.equal((await logIn('ann@acme.com', old)).status, 403);
  assert.equal((await ann.call('/gifts')).status, 401, 'older sessions end');
  assert.equal((await request('/auth/forgot', 'POST', { email: 'new@acme.com' })).status, 404);
  assert.equal(inbox.has('new@acme.com'), false);
});

test('password guesses and emails are limited per address', async () => {
  await signIn('ann@acme.com');
  await signIn('bob@acme.com');
  for (let i = 0; i < 10; i++) assert.equal((await logIn('ann@acme.com', 'guess')).status, 403);
  assert.equal((await logIn('ann@acme.com', inbox.get('ann@acme.com')!)).status, 429);
  assert.equal((await logIn('bob@acme.com', inbox.get('bob@acme.com')!)).status, 200);
  const statuses = [];
  for (let i = 0; i < 5; i++) statuses.push((await request('/auth/forgot', 'POST', { email: 'ann@acme.com' })).status);
  assert.deepEqual(statuses, [200, 200, 200, 429, 429]);
  assert.equal((await logIn('ann@acme.com', inbox.get('ann@acme.com')!)).status, 200, 'the last one sent works');
});

test('a failed email leaves nothing behind', async () => {
  mailWorks = false;
  for (let i = 0; i < 6; i++) assert.equal((await request('/auth/start', 'POST', { email: 'ann@acme.com' })).status, 502, 'failures do not count as sent');
  mailWorks = true;
  const ann = await signIn('ann@acme.com');
  const password = inbox.get('ann@acme.com')!;
  mailWorks = false;
  assert.equal((await request('/auth/forgot', 'POST', { email: 'ann@acme.com' })).status, 502);
  assert.equal((await logIn('ann@acme.com', password)).status, 200);
  assert.equal((await ann.call('/gifts')).status, 200);
});

test('people who joined before passwords existed have to prove their email', async () => {
  const ann = await signIn('ann@acme.com');
  await addItem(ann, 'Mug');
  await db.exec('DROP TABLE credentials');
  await Promise.all([initDb(db, config), initDb(db, config)]);
  assert.equal((await ann.call('/wishlist')).status, 401);
  inbox.clear();
  const again = await signIn('ann@acme.com', null);
  assert.equal((await again.get<MyItem[]>('/wishlist')).length, 1, 'their wishlist is still there');
});

test('admin sign-in needs the right ID and password, and guesses are limited', async () => {
  const attempt = (id: string, password: string) => request('/auth/admin', 'POST', { id, password });
  for (const [id, password] of [['boss', 'guess'], ['other', 'open sesame'], ['', ''], ['admin', 'null']] as const) {
    const res = await attempt(id, password);
    assert.equal(res.status, 403);
    assert.equal(res.headers.get('set-cookie'), null);
  }
  for (let i = 0; i < 6; i++) await attempt('boss', 'guess');
  assert.equal((await attempt('boss', 'open sesame')).status, 429);
  await db.exec('DELETE FROM rate_limits');
  assert.equal((await attempt('Boss', 'open sesame')).status, 200, 'the ID ignores case');
});

test('admin sign-in is off without a password', async () => {
  app = createApp(db, loadConfig({ ALLOWED_EMAIL_DOMAIN: 'acme.com' }), mailer).api;
  for (const password of ['', 'null', 'undefined']) assert.equal((await request('/auth/admin', 'POST', { id: 'admin', password })).status, 503);
});

test('changing the admin password signs the admin out', async () => {
  const boss = await signInAdmin();
  assert.equal((await boss.call('/admin/items')).status, 200);
  app = createApp(db, { ...config, adminPassword: 'a new password' }, mailer).api;
  assert.equal((await boss.call('/admin/items')).status, 401);
});

test('the admin account cannot take part, and nobody becomes admin by email', async () => {
  const boss = await signInAdmin();
  for (const path of ['/gifts', '/wishlist', '/stats']) assert.equal((await boss.call(path)).status, 403, path);
  assert.equal((await addItem(boss, 'Mug')).status, 403);
  assert.equal((await boss.get<Participant[]>('/admin/participants')).length, 0);
  const ann = await signIn('admin@acme.com');
  assert.equal((await ann.call('/admin/items')).status, 403);
  await db.exec(`UPDATE users SET role = 'admin' WHERE email = 'admin@acme.com'`);
  await initDb(db, config);
  assert.equal((await ann.call('/admin/items')).status, 403, 'admins from earlier versions become employees');
});

test('configured domains apply again only when the configuration changes', async () => {
  const domains = async () => (await db.query(`SELECT value FROM settings WHERE key = 'allowed_domains'`))[0]!.value;
  await db.exec(`UPDATE settings SET value = 'acme.com' WHERE key = 'allowed_domains'`);
  await initDb(db, config);
  assert.equal(await domains(), 'acme.com');
  await initDb(db, { ...config, allowedDomains: ['acme.com', 'new.com'] });
  assert.equal(await domains(), 'acme.com,new.com');
});

test('every data endpoint needs a session, and admin endpoints need an admin', async () => {
  const ann = await signIn('ann@acme.com');
  const boss = await signInAdmin();
  await addItem(ann, 'Mug');
  const [item] = await boss.get<AdminItem[]>('/admin/items');
  const adminCalls: [string, string, unknown?][] = [
    ['/admin/overview', 'GET'], ['/admin/items', 'GET'], [`/admin/items/${item!.id}/history`, 'GET'],
    [`/admin/items/${item!.id}`, 'PUT', { name: 'x' }], [`/admin/items/${item!.id}`, 'DELETE'],
    [`/admin/items/${item!.id}/status`, 'POST', { status: 'available' }], [`/admin/items/${item!.id}/finalize`, 'POST', { finalized: true }],
    ['/admin/participants', 'GET'], [`/admin/participants/${item!.owner.id}`, 'GET'], [`/admin/participants/${item!.owner.id}`, 'DELETE'],
    [`/admin/participants/${item!.owner.id}/restore`, 'POST'], ['/admin/settings', 'GET'], ['/admin/settings', 'PUT', { allowedDomains: ['evil.com'] }],
  ];
  for (const [path, method, body] of adminCalls) {
    assert.equal((await request(path, method, body)).status, 401, `${method} ${path} signed out`);
    assert.equal((await ann.call(path, method, body)).status, 403, `${method} ${path} as employee`);
  }
  for (const path of ['/stats', '/gifts', '/wishlist', '/images/x']) assert.equal((await request(path)).status, 401, path);
  const unnamed = await signIn('new@acme.com', null);
  assert.equal((await unnamed.call('/gifts')).status, 403);
});

test('participant responses never reveal owner, claimant or dates', async () => {
  const [ann, bob, cat] = [await signIn('ann@acme.com'), await signIn('bob@acme.com'), await signIn('cat@acme.com')];
  const tagged = await sharp({ create: { width: 40, height: 40, channels: 3, background: 'red' } })
    .withExif({ IFD0: { Artist: 'Ann Secret', Copyright: 'ann@acme.com' } }).jpeg().toBuffer();
  await addItem(ann, 'Mug', { image: new File([new Uint8Array(tagged)], 'ann-secret.jpg', { type: 'image/jpeg' }), url: 'https://shop.com/mug?utm_source=ann&tag=ann-20&color=red' });
  const { id } = await onlyGift(bob);
  await bob.call(`/gifts/${id}/claim`, 'POST');
  await bob.call(`/gifts/${id}/purchase`, 'POST');

  const seen = await onlyGift(cat);
  assert.deepEqual(Object.keys(seen).sort(), ['claimedByMe', 'description', 'finalized', 'id', 'imageUrl', 'name', 'status', 'url']);
  assert.equal(seen.status, 'purchased');
  assert.equal(seen.claimedByMe, false);
  assert.equal(seen.url, 'https://shop.com/mug?color=red');

  const ids = (await db.query<Record<string, string>>('SELECT id, email, name FROM users')).flatMap((u) => Object.values(u).map(String));
  for (const viewer of [ann, cat]) {
    const text = (await Promise.all(['/gifts', '/stats', '/wishlist'].map(async (p) => (await viewer.call(p)).text()))).join();
    for (const secret of ids) assert.ok(!text.includes(secret), `leaked ${secret}`);
  }
  const image = await cat.call(seen.imageUrl!.replace('/api', ''));
  const bytes = Buffer.from(await image.arrayBuffer());
  assert.equal((await sharp(bytes).metadata()).exif, undefined);
  assert.ok(!bytes.includes('Secret'));
  assert.equal(image.headers.get('last-modified'), null);
});

test('text that names the owner or links to a personal wishlist is refused', async () => {
  const ann = await signIn('ann@acme.com', 'Ann Archer');
  for (const extra of [{ description: 'For ann archer!' }, { description: 'ask ann@acme.com' }, { url: 'https://www.amazon.com/hz/wishlist/ls/ABC' }, { url: 'javascript:alert(1)' }, { name: ' ' }]) {
    assert.equal((await addItem(ann, 'Mug', extra)).status, 400, JSON.stringify(extra));
  }
});

test('two items at most and no duplicates, even with simultaneous requests', async () => {
  const ann = await signIn('ann@acme.com');
  const same = await Promise.all([addItem(ann, 'Mug'), addItem(ann, 'mug')]);
  assert.deepEqual(same.map((r) => r.status).sort(), [201, 409]);
  const more = await Promise.all(['A', 'B', 'C', 'D'].map((name) => addItem(ann, name)));
  assert.equal(more.filter((r) => r.status === 201).length, 1);
  assert.equal((await ann.get<MyItem[]>('/wishlist')).length, 2);
});

test('one winner when everyone claims at once', async () => {
  const ann = await signIn('ann@acme.com');
  await addItem(ann, 'Mug');
  const rivals = await Promise.all(Array.from({ length: 20 }, (_, i) => signIn(`rival${i}@acme.com`)));
  const { id } = await onlyGift(rivals[0]!);
  const results = await Promise.all(rivals.map((r) => r.call(`/gifts/${id}/claim`, 'POST')));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(results.filter((r) => r.status === 409).length, 19);
  const holders = await Promise.all(rivals.map(async (r) => (await onlyGift(r)).claimedByMe));
  assert.equal(holders.filter(Boolean).length, 1);
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM events WHERE action = 'claimed'`))[0]!.n, 1);
});

test('claim, purchase and release follow the rules', async () => {
  const [ann, bob, cat, boss] = [await signIn('ann@acme.com'), await signIn('bob@acme.com'), await signIn('cat@acme.com'), await signInAdmin()];
  await addItem(ann, 'Mug');
  const { id } = await onlyGift(bob);
  const post = async (user: Client, action: string) => (await user.call(`/gifts/${id}/${action}`, 'POST')).status;

  assert.equal(await post(ann, 'claim'), 403, 'own item');
  assert.equal((await bob.call(`/wishlist/${id}`, 'DELETE')).status, 404, "someone else's item");
  assert.equal((await bob.call(`/wishlist/${id}`, 'PUT', form({ name: 'Hacked' }))).status, 404);
  assert.equal(await post(bob, 'purchase'), 403, 'not claimed yet');
  assert.equal(await post(bob, 'claim'), 200);
  assert.equal((await ann.call(`/wishlist/${id}`, 'PUT', form({ name: 'New' }))).status, 409, 'locked for the owner');
  assert.equal((await ann.call(`/wishlist/${id}`, 'DELETE')).status, 409);
  for (const action of ['purchase', 'release']) assert.equal(await post(cat, action), 403, action);
  assert.equal(await post(bob, 'purchase'), 200);
  assert.equal(await post(cat, 'claim'), 409);
  for (const action of ['release', 'purchase']) assert.equal(await post(bob, action), 403, `${action} after buying`);
  assert.equal(await post(bob, 'unpurchase'), 404, 'there is no way back');
  assert.equal((await onlyGift(bob)).status, 'purchased');

  const [item] = await boss.get<AdminItem[]>('/admin/items');
  assert.equal(item!.owner.email, 'ann@acme.com');
  assert.equal(item!.claimedBy!.email, 'bob@acme.com');
  assert.equal(item!.purchasedBy!.email, 'bob@acme.com');
  assert.ok(item!.claimedAt && item!.purchasedAt);

  assert.equal((await boss.call(`/admin/items/${id}/status`, 'POST', { status: 'claimed' })).status, 200, 'the admin can correct a mistake');
  assert.equal(await post(bob, 'release'), 200);
  assert.equal(await post(cat, 'claim'), 200);
});

test('the database itself refuses broken states', async () => {
  const ann = await signIn('ann@acme.com');
  await addItem(ann, 'Mug');
  await assert.rejects(db.exec(`UPDATE items SET status = 'claimed', claimed_by = owner_id`), /check constraint/);
  await assert.rejects(db.exec(`UPDATE items SET status = 'claimed'`), /check constraint/);
  await assert.rejects(db.exec(`UPDATE items SET slot = 3`), /check constraint/);
});

test('admin can change status, edit, and remove', async () => {
  const [ann, bob, boss] = [await signIn('ann@acme.com'), await signIn('bob@acme.com'), await signInAdmin()];
  await addItem(ann, 'Mug');
  const { id } = await onlyGift(bob);
  const people = await boss.get<Participant[]>('/admin/participants');
  const idOf = (email: string) => people.find((p) => p.email === email)!.id;
  const set = async (body: object) => (await boss.call(`/admin/items/${id}/status`, 'POST', body)).status;
  assert.equal(await set({ status: 'claimed' }), 400);
  assert.equal(await set({ status: 'claimed', claimantId: idOf('ann@acme.com') }), 400);
  assert.equal(await set({ status: 'purchased', claimantId: idOf('bob@acme.com') }), 200);
  const [item] = await boss.get<AdminItem[]>('/admin/items');
  assert.equal(item!.claimedBy!.email, 'bob@acme.com');
  assert.equal(item!.purchasedBy!.email, 'admin');
  assert.equal(await set({ status: 'available' }), 200);
  assert.equal((await boss.call(`/admin/items/${id}`, 'PUT', { name: 'Cup' })).status, 200);
  assert.equal((await onlyGift(bob)).name, 'Cup');
  assert.equal((await boss.call(`/admin/items/${id}`, 'DELETE')).status, 200);
  assert.equal((await bob.get<Gift[]>('/gifts')).length, 0);
});

test('removing a participant frees their claims, keeps purchases and blocks sign-in', async () => {
  const [ann, bob, boss] = [await signIn('ann@acme.com'), await signIn('bob@acme.com'), await signInAdmin()];
  await addItem(ann, 'Mug');
  await addItem(ann, 'Book');
  await addItem(bob, 'Lamp');
  const [first, second] = await bob.get<Gift[]>('/gifts');
  const cat = await signIn('cat@acme.com');
  await cat.call(`/gifts/${first!.id}/claim`, 'POST');
  await bob.call(`/gifts/${second!.id}/claim`, 'POST');
  await bob.call(`/gifts/${second!.id}/purchase`, 'POST');
  const people = await boss.get<Participant[]>('/admin/participants');
  for (const email of ['bob@acme.com', 'cat@acme.com']) {
    assert.equal((await boss.call(`/admin/participants/${people.find((p) => p.email === email)!.id}`, 'DELETE')).status, 200);
  }
  assert.equal((await bob.call('/gifts')).status, 401);
  const items = await boss.get<AdminItem[]>('/admin/items');
  assert.equal(items.length, 2);
  assert.equal(items.find((i) => i.id === first!.id)!.status, 'available');
  assert.equal(items.find((i) => i.id === second!.id)!.purchasedBy!.email, 'bob@acme.com');
  assert.equal((await request('/auth/start', 'POST', { email: 'bob@acme.com' })).status, 403);
});

test('changing the allowed domain cuts off old addresses but not the admin', async () => {
  const [ann, boss] = [await signIn('ann@acme.com'), await signInAdmin()];
  assert.equal((await boss.call('/admin/settings', 'PUT', { allowedDomains: ['not a domain'] })).status, 400);
  assert.equal((await boss.call('/admin/settings', 'PUT', { allowedDomains: ['@New.com'] })).status, 200);
  assert.equal((await request('/auth/start', 'POST', { email: 'zed@new.com' })).status, 200);
  assert.equal((await ann.call('/gifts')).status, 401);
  assert.equal((await boss.call('/admin/items')).status, 200);
});

test('an item can be claimed or edited at the same moment, never both', async () => {
  const [ann, bob] = [await signIn('ann@acme.com'), await signIn('bob@acme.com')];
  await addItem(ann, 'Mug');
  const { id } = await onlyGift(bob);
  const [claim, remove] = await Promise.all([bob.call(`/gifts/${id}/claim`, 'POST'), ann.call(`/wishlist/${id}`, 'DELETE')]);
  assert.equal([claim.status, remove.status].filter((status) => status === 200).length, 1);
});

test('each person can hold one gift, even with simultaneous claims', async () => {
  const [ann, cat, bob, boss] = [await signIn('ann@acme.com'), await signIn('cat@acme.com'), await signIn('bob@acme.com'), await signInAdmin()];
  for (const name of ['Mug', 'Book']) await addItem(ann, name);
  for (const name of ['Lamp', 'Socks']) await addItem(cat, name);
  const gifts = await bob.get<Gift[]>('/gifts');
  const claims = await Promise.all(gifts.map((g) => bob.call(`/gifts/${g.id}/claim`, 'POST')));
  assert.deepEqual(claims.map((r) => r.status).sort(), [200, 409, 409, 409]);

  const mine = (await bob.get<Gift[]>('/gifts')).filter((g) => g.claimedByMe);
  assert.equal(mine.length, 1);
  const other = gifts.find((g) => g.id !== mine[0]!.id)!;
  await bob.call(`/gifts/${mine[0]!.id}/purchase`, 'POST');
  assert.equal((await bob.call(`/gifts/${other.id}/claim`, 'POST')).status, 409, 'a bought gift counts');

  const bobId = (await boss.get<Participant[]>('/admin/participants')).find((p) => p.email === 'bob@acme.com')!.id;
  assert.equal((await boss.call(`/admin/items/${other.id}/status`, 'POST', { status: 'claimed', claimantId: bobId })).status, 409, 'admins too');

  await cat.call(`/gifts/${(await cat.get<Gift[]>('/gifts')).find((g) => g.status === 'available')!.id}/claim`, 'POST');
  const held = (await cat.get<Gift[]>('/gifts')).find((g) => g.claimedByMe)!;
  await cat.call(`/gifts/${held.id}/release`, 'POST');
  assert.equal((await cat.call(`/gifts/${held.id}/claim`, 'POST')).status, 200, 'free to pick again after releasing');
});

test('nobody can claim or purchase their own gift', async () => {
  const [ann, bob] = [await signIn('ann@acme.com'), await signIn('bob@acme.com')];
  await addItem(ann, 'Mug');
  const { id } = await onlyGift(bob);
  assert.equal((await ann.get<Gift[]>('/gifts')).length, 0, 'not offered');
  for (const action of ['claim', 'purchase', 'release']) {
    assert.equal((await ann.call(`/gifts/${id}/${action}`, 'POST')).status, 403, action);
  }
  await bob.call(`/gifts/${id}/claim`, 'POST');
  assert.equal((await ann.call(`/gifts/${id}/purchase`, 'POST')).status, 403, 'while someone else holds it');
});

test('an older database gets the one-gift rule', async () => {
  await db.exec('DROP INDEX items_one_gift_each');
  await initDb(db, config);
  assert.ok((await db.query(`SELECT to_regclass('items_one_gift_each') AS i`))[0]!.i);
});

test('every wish needs a photo, on adding and on editing older ones', async () => {
  const [ann, bob] = [await signIn('ann@acme.com'), await signIn('bob@acme.com')];
  for (const image of ['', new File([], 'empty.png'), new File(['not a photo'], 'fake.png', { type: 'image/png' })]) {
    assert.equal((await addItem(ann, 'Mug', { image })).status, 400);
  }
  assert.equal((await ann.get<MyItem[]>('/wishlist')).length, 0);
  assert.equal((await addItem(ann, 'Mug')).status, 201);
  const { id } = await onlyGift(bob);
  const edit = async (fields: Record<string, string | Blob>) => (await ann.call(`/wishlist/${id}`, 'PUT', form({ name: 'Mug', ...fields }))).status;
  assert.equal(await edit({ removeImage: '1' }), 200, 'keeps the photo it has');
  assert.ok((await onlyGift(bob)).imageUrl);

  await db.exec('DELETE FROM item_images');
  assert.equal((await onlyGift(bob)).imageUrl, null);
  assert.equal(await edit({}), 400);
  assert.equal(await edit({ image: photo() }), 200);
  await db.exec('DELETE FROM item_images');
  assert.equal((await bob.call(`/gifts/${id}/claim`, 'POST')).status, 200, 'older gifts without one can still be claimed');
});

test('a database from when gifts had prices keeps working', async () => {
  const ann = await signIn('ann@acme.com');
  await db.exec('ALTER TABLE items ADD COLUMN price_cents integer NOT NULL CHECK (price_cents > 0)');
  await initDb(db, config);
  assert.equal((await addItem(ann, 'Mug')).status, 201);
});

test('the mail server is found from the address, and refusals are explained', () => {
  assert.equal(serverFor(['acme-com.mail.protection.outlook.com']), 'smtp.office365.com');
  assert.equal(serverFor(['acme-com.a-v1.mx.microsoft']), 'smtp.office365.com');
  assert.equal(serverFor(['alt1.aspmx.l.google.com', 'aspmx.l.google.com']), 'smtp.gmail.com');
  assert.equal(serverFor(['mx.google.com.evil.net']), null);
  assert.equal(serverFor([]), null);

  const { email } = loadConfig({ GMAIL_USER: ' santa@acme.com ', GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop' });
  assert.deepEqual(email, { user: 'santa@acme.com', password: 'abcdefghijklmnop', host: null }, 'the old names still work');
  assert.equal(loadConfig({ EMAIL_USER: 'a@acme.com', EMAIL_PASSWORD: 'my own pass phrase', GMAIL_USER: 'b@acme.com', GMAIL_APP_PASSWORD: 'x' }).email!.password, 'my own pass phrase');
  const why = (reply: string) => explainRefusal('smtp.office365.com', email!, reply).join(' ');
  assert.match(why('535 5.7.139 Authentication unsuccessful, SmtpClientAuthentication is disabled for the Tenant.'), /Authenticated SMTP/);
  assert.match(why("535 5.7.139 Authentication unsuccessful, user is locked by your organization's security defaults policy."), /security defaults/);
  assert.match(why('550 5.7.30 Basic authentication is not supported for Client Submission.'), /exempt/);
  assert.match(why('535 5.7.3 Authentication unsuccessful'), /app password/);
  assert.ok(!why('535 5.7.3 Authentication unsuccessful').includes(email!.password));
});

test('dropped database connections do not reach the user', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const [ann, bob] = [await signIn('ann@acme.com'), await signIn('bob@acme.com')];
  await addItem(ann, 'Mug');
  const { id } = await onlyGift(bob);
  /** Closes every connection while this process is blocked, as when Vercel pauses it. */
  const dropConnections = () =>
    execFileSync('psql', [process.env.TEST_DATABASE_URL!, '-qc', 'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()'], { stdio: 'ignore' });
  for (const action of ['claim', 'release', 'claim', 'purchase']) {
    await Promise.all(Array.from({ length: 8 }, () => bob.call('/gifts')));
    dropConnections();
    assert.equal((await bob.call(`/gifts/${id}/${action}`, 'POST')).status, 200, action);
  }
  dropConnections();
  assert.equal((await addItem(bob, 'Book')).status, 201);
  await assert.rejects(db.tx(async (q) => {
    await q.query(`UPDATE items SET name = 'Changed'`);
    dropConnections();
    await q.query('SELECT 1');
  }));
  assert.equal((await onlyGift(bob)).name, 'Mug', 'a half-finished change is not kept');
});

test('requests from another site are refused', async () => {
  const res = await app.request('/api/auth/logout', { method: 'POST', headers: { origin: 'https://evil.com', host: 'santa.acme.com' } });
  assert.equal(res.status, 403);
});
