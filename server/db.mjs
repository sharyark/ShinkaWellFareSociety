/* eslint-env node */
import pg from 'pg';

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);
const SSL_PARAMS = ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'uselibpqcompat'];

// Remote databases are always reached over verified TLS, whatever the link says.
// Providers with their own certificate authority (Supabase) need its certificate in `ca`.
export function poolConfig(url, ca) {
  const parsed = new URL(url);
  if (LOCAL.has(parsed.hostname)) return { connectionString: url };
  for (const key of SSL_PARAMS) parsed.searchParams.delete(key);
  return { connectionString: parsed.toString(), ssl: ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: true } };
}

export function postgres(url, ca = process.env.DATABASE_CA) {
  if (!url) throw new Error('Set DATABASE_URL and run staff:init.');
  const pool = new pg.Pool({ ...poolConfig(url, ca), max: 4, connectionTimeoutMillis: 8000 });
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
