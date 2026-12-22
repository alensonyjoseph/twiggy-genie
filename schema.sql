CREATE TABLE IF NOT EXISTS accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE, password_hash text,
 profile jsonb NOT NULL, cart jsonb NOT NULL DEFAULT '[]', revision integer NOT NULL DEFAULT 0,
 context jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 digest text PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
 expires timestamptz NOT NULL DEFAULT now()+interval '7 days'
);
CREATE TABLE IF NOT EXISTS restaurants (id text PRIMARY KEY, city text NOT NULL, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS dishes (id text PRIMARY KEY, restaurant text NOT NULL REFERENCES restaurants, data jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS menu_idx ON dishes(restaurant);
CREATE TABLE IF NOT EXISTS approvals (
 digest text PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
 revision integer NOT NULL, snapshot jsonb NOT NULL, extra boolean NOT NULL DEFAULT false,
 expires timestamptz NOT NULL DEFAULT clock_timestamp()+interval '5 minutes'
);
CREATE INDEX IF NOT EXISTS approval_owner ON approvals(owner);
CREATE TABLE IF NOT EXISTS orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
 revision integer NOT NULL, snapshot jsonb NOT NULL, placed timestamptz NOT NULL DEFAULT clock_timestamp(),
 cancelled boolean NOT NULL DEFAULT false, UNIQUE(owner,revision)
);
CREATE INDEX IF NOT EXISTS orders_owner ON orders(owner,placed DESC);
CREATE TABLE IF NOT EXISTS use_buckets (
 id text PRIMARY KEY, starts bigint NOT NULL, hits integer NOT NULL
);
