/* eslint-env node */
import { postgres } from './db.mjs';

let db;
// The production database, or null before DATABASE_URL is configured.
export const remoteDB = () => (process.env.DATABASE_URL ? (db ??= postgres(process.env.DATABASE_URL)) : null);
