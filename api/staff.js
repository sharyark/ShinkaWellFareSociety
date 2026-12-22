/* eslint-env node */
import { postgres } from '../server/db.mjs';
import { handle } from '../server/http.mjs';
import { cleanup } from '../server/portal.mjs';

let db;
const getDB = () => (db ??= postgres(process.env.DATABASE_URL));

export default async function handler(req, res) {
  // Sweep expired pins even if nobody signs in for several days.
  if (
    req.method === 'GET' &&
    process.env.CRON_SECRET &&
    req.headers.authorization === 'Bearer ' + process.env.CRON_SECRET
  ) {
    res.setHeader('Cache-Control', 'no-store');
    try {
      await getDB().transaction(cleanup);
      res.statusCode = 204;
    } catch {
      res.statusCode = 503;
    }
    return res.end();
  }
  return handle(req, res, getDB);
}
