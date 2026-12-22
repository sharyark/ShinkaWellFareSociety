import { SECTIONS, clean } from '../src/data/schema.js';
import { services as defaultServices } from '../src/data/content.js';

// Canonical address used in the sitemap.
const ORIGIN = 'https://www.shinkawelfaresociety.com';
const PAGES = [
  ['', 'weekly', '1.0'], ['about'], ['mission'], ['history'], ['team'], ['service'],
  ['financial', 'weekly'], ['contact'], ['donate', 'monthly', '0.9'], ['joinus'],
];
const ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

// Vercel's CDN keeps a copy for a minute so most page views never reach the function or
// database. Browsers always revalidate, so an edit shows up on the next visit after that.
function shared(res, seconds) {
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('Vercel-CDN-Cache-Control', `max-age=${seconds}, stale-while-revalidate=86400`);
}

async function stored(db) {
  if (!db) return [];
  return (await db.query('SELECT section, value, updated FROM sw_site')).rows.filter((r) =>
    Object.hasOwn(SECTIONS, r.section),
  );
}

function fail(res, status, message) {
  res.statusCode = status;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ error: message }));
}

// GET /api/content           -> { sections: { name: value } } for sections the admin edited
// GET /api/content?image=id  -> an uploaded photo
export async function handleContent(req, res, getDB) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'GET required.');
  const image = new URL(req.url, 'http://local').searchParams.get('image');
  try {
    const db = await getDB();
    if (image !== null) {
      const row =
        db && ID.test(image) ? (await db.query('SELECT type, data FROM sw_images WHERE id=$1', [image])).rows[0] : null;
      if (!row) return fail(res, 404, 'Not found.');
      res.setHeader('Content-Type', row.type);
      // Ids are never reused, so a photo can be cached for good.
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      return res.end(req.method === 'HEAD' ? undefined : Buffer.from(row.data));
    }
    const sections = Object.fromEntries((await stored(db)).map((r) => [r.section, r.value]));
    res.setHeader('Content-Type', 'application/json');
    shared(res, 60);
    res.end(JSON.stringify({ sections }));
  } catch (error) {
    console.error('Content unavailable', error.code || error.name);
    fail(res, 503, 'Content unavailable.');
  }
}

export async function handleSitemap(req, res, getDB) {
  let rows = [];
  try {
    rows = await stored(await getDB());
  } catch (error) {
    console.error('Sitemap content unavailable', error.code || error.name);
  }
  let services = defaultServices;
  const edited = rows.find((r) => r.section === 'services');
  try {
    if (edited) services = clean(SECTIONS.services.schema, edited.value);
  } catch {
    // Invalid stored value: the site falls back to the built-in services too.
  }
  const latest = rows.map((r) => new Date(r.updated).getTime()).sort((a, b) => b - a)[0];
  const lastmod = latest ? `<lastmod>${new Date(latest).toISOString().slice(0, 10)}</lastmod>` : '';
  const urls = [...PAGES, ...services.map((s) => [s.slug])].map(
    ([path, freq = 'monthly', priority = '0.7']) =>
      `  <url><loc>${ORIGIN}/${path}</loc>${lastmod}<changefreq>${freq}</changefreq><priority>${priority}</priority></url>`,
  );
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  shared(res, 3600);
  res.end(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
  );
}
