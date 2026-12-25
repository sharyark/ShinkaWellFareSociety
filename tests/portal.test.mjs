import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { initialize } from '../server/setup.mjs';
import { portal } from '../server/portal.mjs';
import { handle } from '../server/http.mjs';
import { postgres } from '../server/db.mjs';

test('staff lifecycle, private assignments, foreground location leases and revocation', async (t) => {
  const db = process.env.SWS_TEST_DB ? postgres(process.env.SWS_TEST_DB) : new PGlite();
  t.after(() => db.close());
  const temporary = await initialize(db);
  assert.ok(temporary, 'Tests need an empty dedicated database.');
  const login = (name, password) => portal(db, null, { action: 'login', login: name, password }, 'test');
  const call = (session, action, fields) =>
    portal(db, session.cookie, { action, actor: session.data.user.id, ...fields }, 'test');
  const view = async (s) => (await call(s, 'dashboard')).data;
  const activate = async (name, pass) => {
    const temp = await login(name, pass);
    assert.equal((await view(temp)).people, undefined);
    await assert.rejects(call(temp, 'clockIn'), { status: 403 });
    const newSession = await call(temp, 'password', { current: pass, next: randomUUID() });
    await assert.rejects(view(temp), { status: 401 });
    return newSession;
  };
  const admin = await activate('admin', temporary);
  const add = async (name) => {
    const result = await call(admin, 'create', { login: name, name, team: 'Water' });
    return activate(name, result.data.temp);
  };
  const alice = await add('alice');
  const bob = await add('bob');
  const employee = alice.data.user.id;
  const person = async () => (await view(admin)).people.find((p) => p.id === employee);
  const share = async () => (await call(alice, 'share', { consent: true })).data.lease;
  const gps = { lat: 33.945, lng: 72.53, accuracy: 10 };
  const point = (lease) => call(alice, 'point', { lease, ...gps });

  await t.test('only admin manages accounts, staff see and update only their own tasks', async () => {
    await assert.rejects(call(alice, 'create'), { status: 403 });
    await assert.rejects(call(bob, 'dashboard', { actor: employee }), { status: 401 });
    await assert.rejects(call(admin, 'clockIn'), { status: 403 });
    await call(admin, 'assign', { employee, title: 'Check filter', place: 'Village' });
    const task = (await view(alice)).tasks[0].id;
    assert.deepEqual((await view(bob)).tasks, []);
    assert.equal((await view(alice)).people.length, 1);
    await assert.rejects(share(), { status: 409 });
    await call(alice, 'clockIn');
    await call(bob, 'clockIn');
    await assert.rejects(call(bob, 'progress', { task, status: 'In progress' }), { status: 409 });
    await call(alice, 'progress', { task, status: 'In progress' });
    await call(alice, 'progress', { task, status: 'Completed' });
    assert.equal((await view(admin)).tasks[0].status, 'Completed');
  });

  await t.test('sharing is opt-in, newest point only, coordinates returned only to admin', async () => {
    assert.equal((await person()).lat, null);
    await assert.rejects(call(alice, 'share'), { status: 400 });
    const lease = await share();
    await assert.rejects(call(alice, 'point', { ...gps, lat: 200, lease }), { status: 400 });
    await assert.rejects(call(bob, 'point', { ...gps, lease }), { status: 409 });
    await point(lease);
    await call(alice, 'point', { ...gps, lat: 33.95, lease });
    assert.equal((await person()).lat, 33.95);
    assert.equal((await view(alice)).people[0].lat, undefined);
    const next = await share();
    await point(next);
    await call(alice, 'stop', { lease });
    assert.equal((await person()).lat, gps.lat);
    await assert.rejects(point(lease), { status: 409 });
    await call(alice, 'stop', { lease: next });
    await assert.rejects(point(next), { status: 409 });
    assert.equal((await person()).lat, null);
  });

  await t.test('app beacons need a live lease, open duty and a signed-in account', async () => {
    const beacon = (lease, extra = {}) =>
      portal(db, null, { action: 'beacon', lease, ...gps, ...extra }, 'test');
    const lease = await share();
    await beacon(lease, { lat: 33.96 });
    assert.equal((await person()).lat, 33.96);
    await assert.rejects(beacon(randomUUID()), { status: 409 });
    await assert.rejects(beacon(lease, { lat: 'x' }), { status: 400 });
    await assert.rejects(beacon('not-a-lease'), { status: 400 });
    await call(alice, 'stop', { lease });
    await assert.rejects(beacon(lease), { status: 409 });
    const again = await share();
    await beacon(again);
    await call(alice, 'clockOut');
    await assert.rejects(beacon(again), { status: 409 });
    await call(alice, 'clockIn');
  });

  await t.test('expiry, duty end and account suspension remove the pin', async () => {
    const stale = await share();
    await point(stale);
    await db.exec("UPDATE sw_locations SET received=now()-interval '91 seconds'");
    await assert.rejects(point(stale), { status: 409 });
    assert.equal((await person()).lat, null);
    const last = await share();
    await point(last);
    await call(alice, 'clockOut');
    await call(alice, 'clockIn');
    await assert.rejects(point(last), { status: 409 });
    await point(await share());
    await call(admin, 'disable', { employee });
    await assert.rejects(view(alice), { status: 401 });
    assert.equal((await person()).started, null);
    assert.equal((await person()).lat, null);
    const enabled = await call(admin, 'enable', { employee });
    const restored = await activate('alice', enabled.data.temp);
    await call(restored, 'clockIn');
    await db.exec("UPDATE sw_duties SET started=now()-interval '13 hours' WHERE ended IS NULL");
    assert.equal((await person()).started, null);
    await call(admin, 'reset', { employee });
    await assert.rejects(view(restored), { status: 401 });
    await call(admin, 'logout');
    await assert.rejects(view(admin), { status: 401 });
  });
});

test('private HTTP responses are not cacheable and cross-origin requests are rejected', async () => {
  const req = {
    method: 'POST',
    headers: { host: 'portal.test', origin: 'https://other.test', 'content-type': 'application/json' },
    body: { action: 'dashboard' },
  };
  const res = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    end() {},
  };
  await handle(req, res, () => assert.fail('unexpected database access'));
  assert.equal(res.statusCode, 403);
  assert.match(res.headers['Cache-Control'], /no-store/);
});

test('only lease beacons are accepted without a same-site origin', async () => {
  const headers = { host: 'portal.test', 'content-type': 'application/json' };
  const res = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } });
  const login = res();
  await handle({ method: 'POST', headers, body: { action: 'login', login: 'x' } }, login, () =>
    assert.fail('unexpected database access'),
  );
  assert.equal(login.statusCode, 403);
  let reached = false;
  const beacon = res();
  await handle({ method: 'POST', headers, socket: {}, body: { action: 'beacon', lease: 'bad' } }, beacon, () => {
    reached = true;
    return {};
  });
  assert.ok(reached);
  assert.equal(beacon.statusCode, 400);
});
