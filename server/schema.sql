CREATE TABLE IF NOT EXISTS sw_users (
  id uuid PRIMARY KEY,
  login text UNIQUE NOT NULL,
  name text NOT NULL,
  team text NOT NULL,
  role text NOT NULL CHECK(role IN ('admin','staff')),
  enabled boolean NOT NULL DEFAULT true,
  password text NOT NULL,
  temporary boolean NOT NULL DEFAULT true,
  session_hash text UNIQUE,
  expires timestamptz
);
CREATE TABLE IF NOT EXISTS sw_attempts (
  key text PRIMARY KEY,
  until_time timestamptz NOT NULL,
  attempts integer NOT NULL
);
CREATE TABLE IF NOT EXISTS sw_duties (
  id uuid PRIMARY KEY,
  employee uuid NOT NULL REFERENCES sw_users(id),
  started timestamptz NOT NULL DEFAULT now(),
  ended timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS sw_on_duty ON sw_duties(employee) WHERE ended IS NULL;
CREATE INDEX IF NOT EXISTS sw_duty_log ON sw_duties(employee, started DESC);
CREATE TABLE IF NOT EXISTS sw_locations (
  employee uuid PRIMARY KEY REFERENCES sw_users(id),
  lease uuid NOT NULL,
  lat double precision,
  lng double precision,
  accuracy double precision,
  received timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sw_tasks (
  id uuid PRIMARY KEY,
  employee uuid NOT NULL REFERENCES sw_users(id),
  title text NOT NULL,
  place text NOT NULL,
  status text NOT NULL DEFAULT 'Assigned' CHECK(status IN ('Assigned','In progress','Completed','Cancelled')),
  updated timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sw_work ON sw_tasks(employee, updated DESC);
-- Website content edited by the admin. One row per section; missing rows use the built-in content.
CREATE TABLE IF NOT EXISTS sw_site (
  section text PRIMARY KEY,
  value jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  updated timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sw_images (
  id uuid PRIMARY KEY,
  type text NOT NULL CHECK(type IN ('image/jpeg','image/png','image/webp')),
  data bytea NOT NULL,
  created timestamptz NOT NULL DEFAULT now()
);

-- The server connects as the schema owner. No client database roles have policies.
ALTER TABLE sw_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE sw_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sw_duties ENABLE ROW LEVEL SECURITY;
ALTER TABLE sw_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE sw_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE sw_site ENABLE ROW LEVEL SECURITY;
ALTER TABLE sw_images ENABLE ROW LEVEL SECURITY;
