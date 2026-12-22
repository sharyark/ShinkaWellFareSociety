/* eslint-env node */
import pg from 'pg';

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);
const SSL_PARAMS = ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'uselibpqcompat'];

// Remote databases are always reached over TLS, whatever the link says, and the server's
// certificate is verified. Providers with their own certificate authority (Supabase) need
// its certificate in `ca`. Only an explicit mode 'no-verify' skips verification: still
// encrypted, but open to interception, so it is meant for throwaway trial setups.
export function poolConfig(url, ca, mode) {
  const parsed = new URL(url);
  if (LOCAL.has(parsed.hostname)) return { connectionString: url };
  for (const key of SSL_PARAMS) parsed.searchParams.delete(key);
  const ssl = mode === 'no-verify' ? { rejectUnauthorized: false } : ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: true };
  return { connectionString: parsed.toString(), ssl };
}

export function postgres(url, ca = process.env.DATABASE_CA, mode = process.env.DATABASE_SSL) {
  if (!url) throw new Error('Set DATABASE_URL and run staff:init.');
  const config = poolConfig(url, ca, mode);
  if (config.ssl?.rejectUnauthorized === false)
    console.warn('DATABASE_SSL=no-verify: the database certificate is not checked. Use only for trials.');
  const pool = new pg.Pool({ ...config, max: 4, connectionTimeoutMillis: 8000 });
  pool.on('error', () => console.error('Staff database connection closed.'));
  return {
    exec: (sql) => pool.query(sql),
    query: (sql, params) => pool.query(sql, params),
    close: () => pool.end(),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
