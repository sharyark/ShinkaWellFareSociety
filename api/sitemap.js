/* eslint-env node */
import { handleSitemap } from '../server/content.mjs';
import { remoteDB } from '../server/remote.mjs';

// Served at /sitemap.xml (see vercel.json) so new service pages are listed automatically.
export default function handler(req, res) {
  return handleSitemap(req, res, remoteDB);
}
