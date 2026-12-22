import { postgres } from './db.mjs';
import { localDatabase, initialize } from './setup.mjs';

const remote = process.argv.includes('--remote');
if (remote && !process.env.DATABASE_URL) throw new Error('Set DATABASE_URL for --remote.');
const db = remote ? postgres(process.env.DATABASE_URL) : await localDatabase();
try {
  const secret = await initialize(db, process.argv.includes('--reset-admin'));
  console.log(
    secret
      ? `Username: admin\nTemporary password: ${secret}\nChange it on sign-in.`
      : 'No admin credentials changed.',
  );
} finally {
  await db.close();
}
