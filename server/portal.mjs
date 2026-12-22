import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const digest = (text) => createHash('sha256').update(text).digest('hex');
const secret = () => randomBytes(24).toString('base64url');

export async function hashPassword(password, salt = secret()) {
  const key = await derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
  return salt + '.' + key.toString('hex');
}

async function matches(candidate, hash) {
  const result = await hashPassword(candidate, hash?.split('.')[0]);
  return hash && timingSafeEqual(Buffer.from(result), Buffer.from(hash));
}

export class PortalError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function check(value, message, status = 400) {
  if (!value) throw new PortalError(status, message);
}
function field(value, max, label) {
  check(typeof value === 'string' && value.trim().length && value.length <= max, 'Check ' + label + '.');
  return value.trim();
}
function username(value) {
  const name = field(value, 40, 'username').toLowerCase();
  check(/^[a-z0-9][a-z0-9._-]{2,39}$/.test(name), 'Use 3–40 letters, digits, dots, underscores or hyphens.');
  return name;
}
function id(value) {
  check(
    typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value),
    'Invalid reference.',
  );
  return value;
}
function password(value) {
  check(
    typeof value === 'string' && value.length <= 128 && value.trim().length >= 12,
    'Use a password of 12–128 characters.',
  );
  return value;
}
const first = async (tx, sql, params = []) => (await tx.query(sql, params)).rows[0];
const profile = ({ id, name, team, login, role, temporary }) => ({ id, name, team, login, role, temporary });
const removePin = (tx, uid) => tx.query('DELETE FROM sw_locations WHERE employee=$1', [uid]);

// Persist throttles even when the login transaction fails.
async function throttle(db, key, limit) {
  const entry = await db.transaction(async (tx) => {
    await tx.query('DELETE FROM sw_attempts WHERE until_time<now()');
    return first(
      tx,
      `INSERT INTO sw_attempts VALUES($1, now()+interval '10 minutes',1)
      ON CONFLICT(key) DO UPDATE SET attempts=sw_attempts.attempts+1 RETURNING attempts`,
      [digest(key)],
    );
  });
  check(entry.attempts <= limit, 'Too many attempts. Try again in 10 minutes.', 429);
}

async function issueSession(tx, u) {
  const token = secret();
  await tx.query("UPDATE sw_users SET session_hash=$1,expires=now()+interval '16 hours' WHERE id=$2", [
    digest(token),
    u.id,
  ]);
  await removePin(tx, u.id);
  return { cookie: token, data: { user: profile(u) } };
}

export async function cleanup(tx) {
  await tx.query(
    "UPDATE sw_duties SET ended=started+interval '12 hours' WHERE ended IS NULL AND started<=now()-interval '12 hours'",
  );
  await tx.query(`DELETE FROM sw_locations l WHERE received<=now()-interval '90 seconds'
    OR NOT EXISTS(SELECT 1 FROM sw_duties WHERE employee=l.employee AND ended IS NULL)
    OR NOT EXISTS(SELECT 1 FROM sw_users WHERE id=l.employee AND expires>now() AND enabled)`);
}

async function dashboard(tx, u) {
  const admin = u.role === 'admin';
  const filter = admin ? null : u.id;
  const people = (
    await tx.query(
      `SELECT u.id,u.name,u.login,u.team,u.enabled,d.started,
      l.received,l.accuracy,${admin ? 'l.lat,l.lng' : 'l.lease'}
    FROM sw_users u LEFT JOIN sw_duties d ON d.employee=u.id AND d.ended IS NULL AND d.started>now()-interval '12 hours'
    LEFT JOIN sw_locations l ON l.employee=u.id AND d.started IS NOT NULL AND u.enabled
      AND u.expires>now() AND l.received>now()-interval '90 seconds'
    WHERE u.role='staff' AND ($1::uuid IS NULL OR u.id=$1) ORDER BY u.name`,
      [filter],
    )
  ).rows;
  const tasks = (
    await tx.query(
      `SELECT * FROM sw_tasks WHERE ($1::uuid IS NULL OR employee=$1)
    AND (status IN ('Assigned','In progress') OR updated>now()-interval '30 days')
    ORDER BY updated DESC`,
      [filter],
    )
  ).rows;
  return { user: profile(u), people, tasks, now: (await first(tx, 'SELECT clock_timestamp() AS time')).time };
}

async function manage(tx, body) {
  const { action } = body;
  if (action === 'create') {
    const temp = secret();
    const result = await first(
      tx,
      `INSERT INTO sw_users(id,name,login,team,role,password)
      VALUES($1,$2,$3,$4,'staff',$5) ON CONFLICT DO NOTHING RETURNING login`,
      [
        randomUUID(),
        field(body.name, 80, 'name'),
        username(body.login),
        field(body.team, 80, 'team'),
        await hashPassword(temp),
      ],
    );
    check(result, 'Username already taken.', 409);
    return { login: result.login, temp };
  }
  if (action === 'cancel') {
    const task = await first(
      tx,
      `UPDATE sw_tasks SET status='Cancelled',updated=now()
      WHERE id=$1 AND status IN ('Assigned','In progress') RETURNING id`,
      [id(body.task)],
    );
    check(task, 'Task is no longer open.', 409);
    return {};
  }
  const uid = id(body.employee);
  const employee = await first(tx, "SELECT * FROM sw_users WHERE id=$1 AND role='staff' FOR UPDATE", [uid]);
  check(employee, 'Employee not found.', 404);
  if (action === 'assign') {
    check(employee.enabled, 'Account is disabled.');
    await tx.query('INSERT INTO sw_tasks(id,employee,title,place) VALUES($1,$2,$3,$4)', [
      randomUUID(),
      uid,
      field(body.title, 160, 'task'),
      field(body.place, 120, 'work area'),
    ]);
  } else if (action === 'edit') {
    await tx.query('UPDATE sw_users SET name=$1,team=$2 WHERE id=$3', [
      field(body.name, 80, 'name'),
      field(body.team, 80, 'team'),
      uid,
    ]);
  } else if (action === 'disable' || action === 'reset' || action === 'enable') {
    check(employee.enabled === (action !== 'enable'), 'Account status changed. Refresh and retry.', 409);
    await removePin(tx, uid);
    await tx.query('UPDATE sw_duties SET ended=now() WHERE employee=$1 AND ended IS NULL', [uid]);
    const temp = secret();
    await tx.query(
      `UPDATE sw_users SET enabled=$1,session_hash=NULL,temporary=true,password=$2 WHERE id=$3`,
      [action !== 'disable', await hashPassword(temp), uid],
    );
    if (action !== 'disable') return { login: employee.login, temp };
  }
  return {};
}

async function employeeWork(tx, uid, body) {
  const { action } = body;
  if (action === 'clockIn') {
    await tx.query('INSERT INTO sw_duties(id,employee) VALUES($1,$2) ON CONFLICT DO NOTHING', [
      randomUUID(),
      uid,
    ]);
    return {};
  }
  if (action === 'clockOut') {
    await tx.query('UPDATE sw_duties SET ended=now() WHERE employee=$1 AND ended IS NULL', [uid]);
    await removePin(tx, uid);
    return {};
  }
  if (action === 'stop') {
    await tx.query('DELETE FROM sw_locations WHERE employee=$1 AND lease=$2', [uid, id(body.lease)]);
    return {};
  }
  const duty = await first(
    tx,
    "SELECT id FROM sw_duties WHERE employee=$1 AND ended IS NULL AND started>now()-interval '12 hours'",
    [uid],
  );
  check(duty, 'Start duty first.', 409);
  if (action === 'share') {
    check(body.consent === true, 'Sharing needs your consent.');
    await removePin(tx, uid);
    const lease = randomUUID();
    await tx.query('INSERT INTO sw_locations(employee,lease) VALUES($1,$2)', [uid, lease]);
    return { lease };
  }
  if (action === 'point') {
    const { lat, lng, accuracy } = body;
    check(
      [lat, lng, accuracy].every(Number.isFinite) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lng) <= 180 &&
        accuracy >= 0 &&
        accuracy <= 100000,
      'Invalid GPS reading.',
    );
    const result = await first(
      tx,
      `UPDATE sw_locations SET lat=$1,lng=$2,accuracy=$3,received=clock_timestamp()
      WHERE employee=$4 AND lease=$5 AND received>clock_timestamp()-interval '90 seconds' RETURNING received`,
      [lat, lng, accuracy, uid, id(body.lease)],
    );
    check(result, 'Sharing expired or stopped. Start sharing again.', 409);
    return result;
  }
  if (action === 'progress') {
    const { status } = body;
    check(['In progress', 'Completed'].includes(status), 'Invalid task status.');
    const task = await first(
      tx,
      `UPDATE sw_tasks SET status=$1,updated=now()
      WHERE id=$2 AND employee=$3 AND status=$4 RETURNING id`,
      [status, id(body.task), uid, status === 'Completed' ? 'In progress' : 'Assigned'],
    );
    check(task, 'Task unavailable or already updated.', 409);
    return {};
  }
  throw new PortalError(400, 'Unknown action.');
}

export async function portal(db, token, body, ip) {
  const { action } = body;
  if (action === 'login') {
    const login = username(body.login);
    await throttle(db, 'ip:' + ip, 100);
    await throttle(db, 'login:' + login, 12);
    return db.transaction(async (tx) => {
      const u = await first(tx, 'SELECT * FROM sw_users WHERE login=$1 FOR UPDATE', [login]);
      const ok = await matches(password(body.password), u?.password);
      check(ok && u.enabled, 'Check your username and password or contact the office.', 401);
      await tx.query('DELETE FROM sw_attempts WHERE key=$1', [digest('login:' + login)]);
      return issueSession(tx, u);
    });
  }
  if (action === 'dashboard' && !token) return { data: { user: null } };
  check(token, 'Sign in again.', 401);
  if (action === 'password') await throttle(db, 'pass:' + token, 10);
  // Cleanup commits independently, including when an expired location write is rejected.
  await db.transaction(cleanup);
  return db.transaction(async (tx) => {
    const u = await first(
      tx,
      `SELECT * FROM sw_users WHERE session_hash=$1 AND enabled AND expires>now() FOR UPDATE`,
      [digest(token)],
    );
    check(
      u && ((action === 'dashboard' && !body.actor) || body.actor === u.id),
      'Session ended. Sign in again.',
      401,
    );
    if (action === 'logout') {
      await removePin(tx, u.id);
      await tx.query('UPDATE sw_users SET session_hash=NULL WHERE id=$1', [u.id]);
      return { cookie: '', data: {} };
    }
    if (action === 'password') {
      check(await matches(password(body.current), u.password), 'Current password is incorrect.');
      check(body.current !== body.next, 'Choose a different password.');
      await tx.query('UPDATE sw_users SET password=$1,temporary=false WHERE id=$2', [
        await hashPassword(password(body.next)),
        u.id,
      ]);
      return issueSession(tx, { ...u, temporary: false });
    }
    if (action === 'dashboard') return { data: u.temporary ? { user: profile(u) } : await dashboard(tx, u) };
    check(!u.temporary, 'Change your temporary password first.', 403);
    if (['assign', 'create', 'reset', 'disable', 'enable', 'edit', 'cancel'].includes(action)) {
      check(u.role === 'admin', 'Admin access required.', 403);
      return { data: await manage(tx, body) };
    }
    check(u.role === 'staff', 'Staff access required.', 403);
    return { data: await employeeWork(tx, u.id, body) };
  });
}
