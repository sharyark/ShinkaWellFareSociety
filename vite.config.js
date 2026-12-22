import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { handle } from './server/http.mjs';
import { initialize, localDatabase } from './server/setup.mjs';

// Development and preview never connect to the production database.
function localStaff(server) {
  let pending;
  async function open() {
    const db = await localDatabase();
    const secret = await initialize(db);
    if (secret)
      server.config.logger.info(
        `Local staff login: admin\nTemporary password: ${secret}\nChange it on sign-in.`,
      );
    return db;
  }
  server.httpServer?.once('close', () => pending?.then((db) => db.close()));
  server.middlewares.use('/api/staff', (req, res) => handle(req, res, () => (pending ??= open()), true));
}

export default defineConfig({
  plugins: [
    react(),
    { name: 'local-staff', configureServer: localStaff, configurePreviewServer: localStaff },
  ],
});
