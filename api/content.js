/* eslint-env node */
import { handleContent } from '../server/content.mjs';
import { remoteDB } from '../server/remote.mjs';

export default function handler(req, res) {
  return handleContent(req, res, remoteDB);
}
