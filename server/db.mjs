import pg from 'pg';

export function postgres(url) {
  if (!url) throw new Error('Set DATABASE_URL and run staff:init.');
  const pool = new pg.Pool({ connectionString: url, max: 4, connectionTimeoutMillis: 8000 });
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
