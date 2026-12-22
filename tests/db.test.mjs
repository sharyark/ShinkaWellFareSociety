import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poolConfig } from '../server/db.mjs';

const supabase = 'postgresql://postgres.abc:p%40ss@aws-0-ap-south-1.pooler.supabase.com:6543/postgres';

test('remote databases always use verified TLS', () => {
  assert.deepEqual(poolConfig(supabase), { connectionString: supabase, ssl: { rejectUnauthorized: true } });
  const neon = poolConfig('postgresql://u:p@ep-x.neon.tech/db?sslmode=require&channel_binding=require');
  assert.equal(neon.connectionString, 'postgresql://u:p@ep-x.neon.tech/db?channel_binding=require');
  assert.deepEqual(neon.ssl, { rejectUnauthorized: true });
  // A link asking for no encryption or no verification is overruled.
  for (const mode of ['disable', 'no-verify'])
    assert.deepEqual(poolConfig(supabase + '?sslmode=' + mode).ssl, { rejectUnauthorized: true });
});

test('a provided certificate is trusted for the connection', () => {
  const ca = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';
  assert.deepEqual(poolConfig(supabase + '?sslmode=require', ca), {
    connectionString: supabase,
    ssl: { ca, rejectUnauthorized: true },
  });
});

test('local test databases connect without TLS', () => {
  const local = 'postgresql://postgres@localhost:5432/test';
  assert.deepEqual(poolConfig(local), { connectionString: local });
});

test('certificate checks are skipped only when explicitly requested', () => {
  assert.deepEqual(poolConfig(supabase, undefined, 'no-verify').ssl, { rejectUnauthorized: false });
  assert.deepEqual(poolConfig(supabase, undefined, 'yes').ssl, { rejectUnauthorized: true });
  assert.deepEqual(poolConfig(supabase + '?sslmode=no-verify').ssl, { rejectUnauthorized: true });
});
