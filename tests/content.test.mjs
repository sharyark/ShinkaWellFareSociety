import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { initialize } from '../server/setup.mjs';
import { portal, pruneImages } from '../server/portal.mjs';
import { handle } from '../server/http.mjs';
import { handleContent, handleSitemap } from '../server/content.mjs';
import { postgres } from '../server/db.mjs';
import { SECTIONS, clean } from '../src/data/schema.js';
import * as defaults from '../src/data/content.js';

function response() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    end(body) {
      this.body = body;
    },
  };
}
async function get(handler, db, url) {
  const res = response();
  await handler({ method: 'GET', url, headers: {} }, res, () => db);
  return res;
}

test('built-in content passes its own validation', () => {
  for (const [key, { schema }] of Object.entries(SECTIONS)) clean(schema, defaults[key]);
});

test('only the admin edits website content, with validation, revisions and photos', async (t) => {
  const db = process.env.SWS_TEST_DB ? postgres(process.env.SWS_TEST_DB) : new PGlite();
  t.after(() => db.close());
  const temporary = await initialize(db);
  assert.ok(temporary, 'Tests need an empty dedicated database.');
  const login = (name, password) => portal(db, null, { action: 'login', login: name, password }, 'test');
  const call = async (session, action, fields) =>
    (await portal(db, session.cookie, { action, actor: session.data.user.id, ...fields }, 'test')).data;
  const activate = async (name, pass) => {
    const temp = await login(name, pass);
    return portal(db, temp.cookie, { action: 'password', actor: temp.data.user.id, current: pass, next: randomUUID() }, 'test');
  };
  const admin = await activate('admin', temporary);
  const staff = await activate('carol', (await call(admin, 'create', { login: 'carol', name: 'Carol', team: 'Water' })).temp);
  const ledger = { year: 2026, month: 'November', url: 'https://www.facebook.com/photo.php?fbid=1' };
  const publicSections = async () => JSON.parse((await get(handleContent, db, '/api/content')).body).sections;

  await t.test('staff cannot read or change website content', async () => {
    await assert.rejects(call(staff, 'siteLoad'), { status: 403 });
    await assert.rejects(call(staff, 'siteSave', { section: 'ledgers', value: [ledger] }), { status: 403 });
    await assert.rejects(call(staff, 'imageUpload', { data: 'iVBORw0KGgo=' }), { status: 403 });
  });

  await t.test('saves are validated and versioned; reset returns to the built-in content', async () => {
    assert.deepEqual((await call(admin, 'siteLoad')).sections, {});
    assert.deepEqual(await publicSections(), {});
    await assert.rejects(call(admin, 'siteSave', { section: 'nope', value: [] }), { status: 400 });
    await assert.rejects(
      call(admin, 'siteSave', { section: 'ledgers', value: [{ ...ledger, url: 'javascript:alert(1)' }] }),
      { status: 400, message: /https/ },
    );
    const saved = await call(admin, 'siteSave', { section: 'ledgers', value: [ledger], revision: 0 });
    assert.equal(saved.revision, 1);
    await assert.rejects(call(admin, 'siteSave', { section: 'ledgers', value: [], revision: 0 }), { status: 409 });
    assert.deepEqual((await publicSections()).ledgers, [ledger]);
    const res = await get(handleContent, db, '/api/content');
    assert.match(res.headers['cache-control'], /max-age=0, must-revalidate/);
    assert.match(res.headers['vercel-cdn-cache-control'], /max-age=60/);
    await call(admin, 'siteReset', { section: 'ledgers', revision: 1 });
    assert.equal((await publicSections()).ledgers, undefined);
  });

  await t.test('services cannot take over fixed pages and appear in the sitemap', async () => {
    const service = { ...defaults.services[0], slug: 'new-clinic' };
    await assert.rejects(
      call(admin, 'siteSave', { section: 'services', value: [{ ...service, slug: 'donate' }] }),
      { status: 400 },
    );
    await call(admin, 'siteSave', { section: 'services', value: [service] });
    const xml = (await get(handleSitemap, db, '/sitemap.xml')).body;
    assert.match(xml, /shinkawelfaresociety\.com\/new-clinic</);
    assert.match(xml, /shinkawelfaresociety\.com\/donate</);
    assert.doesNotMatch(xml, /\/ambulance</);
  });

  await t.test('photos are checked, served safely and pruned once unused', async () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
    await assert.rejects(call(admin, 'imageUpload', { data: Buffer.from('<script>').toString('base64') }), {
      status: 400,
    });
    const { ref } = await call(admin, 'imageUpload', { data: png.toString('base64') });
    const id = ref.slice('upload:'.length);
    const photo = await get(handleContent, db, '/api/content?image=' + id);
    assert.equal(photo.headers['content-type'], 'image/png');
    assert.equal(photo.headers['x-content-type-options'], 'nosniff');
    assert.deepEqual(Buffer.from(photo.body), png);
    assert.equal((await get(handleContent, db, '/api/content?image=' + randomUUID())).statusCode, 404);
    const member = { name: 'New Member', title: 'Volunteer', photo: ref };
    await assert.rejects(
      call(admin, 'siteSave', { section: 'team', value: [{ ...member, photo: 'upload:' + randomUUID() }] }),
      { status: 409 },
    );
    await call(admin, 'siteSave', { section: 'team', value: [member] });
    await db.exec("UPDATE sw_images SET created=now()-interval '2 days'");
    await db.transaction(pruneImages);
    assert.equal((await get(handleContent, db, '/api/content?image=' + id)).statusCode, 200);
    await call(admin, 'siteSave', { section: 'team', value: [], revision: 1 });
    assert.equal((await get(handleContent, db, '/api/content?image=' + id)).statusCode, 404);
  });
});

test('large bodies are only accepted for website edits', async () => {
  const req = (body) => ({
    method: 'POST',
    headers: { host: 'portal.test', origin: 'https://portal.test', 'content-type': 'application/json' },
    body,
  });
  const res = response();
  await handle(req({ action: 'dashboard', pad: 'x'.repeat(9000) }), res, () => assert.fail('no database access'));
  assert.equal(res.statusCode, 413);
});

test('the public site keeps working before a database is configured', async () => {
  const res = await get(handleContent, null, '/api/content');
  assert.deepEqual(JSON.parse(res.body), { sections: {} });
  assert.match((await get(handleSitemap, null, '/sitemap.xml')).body, /\/ambulance</);
});
