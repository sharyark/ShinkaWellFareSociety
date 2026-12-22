import { readFile, mkdir } from 'node:fs/promises';
import { randomUUID, randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { hashPassword } from './portal.mjs';

export async function localDatabase() {
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = process.env.SWS_DATA_DIR || join(homedir(), '.local/share/shinka-portal');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  return new PGlite(dir);
}

export async function initialize(db, reset = false) {
  await db.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  const secret = randomBytes(18).toString('base64url');
  const result = await db.transaction(async (tx) => {
    const password = await hashPassword(secret);
    if (reset) {
      return tx.query(
        "UPDATE sw_users SET password=$1, temporary=true, session_hash=NULL WHERE role='admin' AND login='admin' RETURNING id",
        [password],
      );
    }
    return tx.query(
      `INSERT INTO sw_users(id,login,name,team,role,password)
      VALUES ($1,'admin','Administrator','Office','admin',$2) ON CONFLICT DO NOTHING RETURNING id`,
      [randomUUID(), password],
    );
  });
  return result.rows.length ? secret : null;
}
