import { portal, PortalError } from './portal.mjs';

// Most requests are tiny. Website edits and photo uploads are larger and admin-only.
const LIMITS = { siteSave: 300000, imageUpload: 1500000 };
const MAX = Math.max(...Object.values(LIMITS));

async function readBody(req) {
  let data = req.body;
  if (data === undefined) {
    data = '';
    req.setEncoding('utf8');
    for await (const part of req) {
      data += part;
      if (data.length > MAX) throw new PortalError(413, 'Request too large.');
    }
  }
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      throw new PortalError(400, 'Invalid JSON.');
    }
  }
  if (!data || typeof data.action !== 'string') throw new PortalError(400, 'Invalid request.');
  if (JSON.stringify(data).length > (Object.hasOwn(LIMITS, data.action) ? LIMITS[data.action] : 8192))
    throw new PortalError(413, 'Request too large.');
  return data;
}

export async function handle(req, res, getDB, local = false) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json');
  const { headers } = req;
  try {
    if (req.method !== 'POST') throw new PortalError(405, 'POST required.');
    if (
      (local && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(headers.host)) ||
      headers['content-type']?.split(';')[0] !== 'application/json'
    )
      throw new PortalError(403, 'Use the staff portal on the same site.');
    const body = await readBody(req);
    // Cookie-based actions must come from this site. Beacons carry their own lease instead of
    // the cookie, so the Android app's native HTTP (which sends no Origin) can deliver them.
    if (body.action !== 'beacon' && headers.origin !== (local ? 'http://' : 'https://') + headers.host)
      throw new PortalError(403, 'Use the staff portal on the same site.');
    const name = local ? 'sws' : '__Host-sws';
    const token = headers.cookie
      ?.split(/;\s*/)
      .find((c) => c.startsWith(name + '='))
      ?.slice(name.length + 1);
    const ip = local
      ? req.socket.remoteAddress
      : headers['x-vercel-forwarded-for'] || req.socket.remoteAddress;
    const { cookie, data } = await portal(await getDB(), token, body, ip);
    if (cookie !== undefined) {
      res.setHeader(
        'Set-Cookie',
        name +
          '=' +
          cookie +
          '; Path=/; SameSite=Strict; HttpOnly; Max-Age=' +
          (cookie ? 57600 : 0) +
          (local ? '' : '; Secure'),
      );
    }
    res.end(JSON.stringify(data));
  } catch (error) {
    const known = error instanceof PortalError;
    if (!known) console.error('Staff portal unavailable', error.code || error.name);
    res.statusCode = known ? error.status : 503;
    res.end(
      JSON.stringify({
        error: known
          ? error.message
          : 'Staff service unavailable. Ask the admin to check the database setup.',
      }),
    );
  }
}
