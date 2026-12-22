/*
 * The important rules live in the schema, so they hold even if application code has a bug:
 *  - two items at most:           slot is 1 or 2, and unique per owner
 *  - no duplicate submissions:    item names are unique per owner
 *  - nobody claims their own:     CHECK (claimed_by <> owner_id)
 *  - one gift per person:       claimed_by is unique across items, bought ones included
 *  - one claimant, consistent status: a single claimed_by column tied to status by CHECKs
 */

/** Kept apart from users, because someone only becomes a participant once they sign in with the password they were sent. */
export const CREDENTIALS = `
CREATE TABLE IF NOT EXISTS credentials (
  email         text PRIMARY KEY CHECK (email = lower(email)),
  -- The password they last signed in with. Null until the first time.
  password_hash text,
  -- One that was emailed but not used yet. The old one keeps working until then, so a stranger's reset changes nothing.
  pending_hash  text
);
`;

export const SCHEMA = `${CREDENTIALS}
CREATE TABLE users (
  id            text PRIMARY KEY,
  email         text NOT NULL UNIQUE CHECK (email = lower(email)),
  name          text,
  role          text NOT NULL DEFAULT 'employee' CHECK (role IN ('admin', 'employee')),
  registered_at timestamptz NOT NULL DEFAULT now(),
  removed_at    timestamptz
);

CREATE TABLE rate_limits (
  key      text PRIMARY KEY,
  count    integer NOT NULL,
  reset_at timestamptz NOT NULL
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id    text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE items (
  id              text PRIMARY KEY,
  owner_id        text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  slot            integer NOT NULL CHECK (slot IN (1, 2)),
  name            text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  description     text NOT NULL DEFAULT '',
  url             text,
  status          text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'claimed', 'purchased')),
  claimed_by      text REFERENCES users (id),
  claimed_email   text,
  claimed_at      timestamptz,
  purchased_by    text REFERENCES users (id),
  purchased_email text,
  purchased_at    timestamptz,
  finalized_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, slot),
  CHECK (claimed_by IS NULL OR claimed_by <> owner_id),
  CHECK ((status = 'available') = (claimed_by IS NULL)),
  CHECK ((status = 'purchased') = (purchased_by IS NOT NULL)),
  CHECK (finalized_at IS NULL OR status = 'purchased')
);
CREATE UNIQUE INDEX items_owner_name ON items (owner_id, lower(name));
CREATE INDEX items_status ON items (status);
CREATE UNIQUE INDEX items_one_gift_each ON items (claimed_by);

CREATE TABLE item_images (
  id      text PRIMARY KEY,
  item_id text NOT NULL UNIQUE REFERENCES items (id) ON DELETE CASCADE,
  data    bytea NOT NULL
);

-- Audit trail, admin only. It keeps no foreign keys so history outlives removed items.
CREATE TABLE events (
  id          integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  item_id     text NOT NULL,
  item_name   text NOT NULL,
  actor_id    text NOT NULL,
  actor_email text NOT NULL,
  action      text NOT NULL,
  detail      text,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_item ON events (item_id);
CREATE INDEX events_actor ON events (actor_id);

CREATE TABLE settings (key text PRIMARY KEY, value text NOT NULL);

-- Everyone except the admin account.
CREATE VIEW participants AS
  SELECT u.id, u.email, u.name, u.role, u.registered_at, u.removed_at FROM users u WHERE u.role = 'employee';
`;
