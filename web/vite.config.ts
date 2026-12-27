import {writeOfflineWorker} from './scripts/offline.mjs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { ViteDevServer, PreviewServer } from 'vite';

async function accounts(server: ViteDevServer | PreviewServer) {
  const { openAccounts } = await import('../backend/web/runtime.mjs');
  const api = await openAccounts(false);
  server.httpServer?.once('close',api.close);
  server.middlewares.use((req,res,next) => {
    if (req.url?.startsWith('/api/account/')) void api.handle(req,res);
    else next();
  });
}

export default defineConfig({
  plugins: [react(), {name:'offline-shell',apply:'build',writeBundle(options){if(options.dir)writeOfflineWorker(options.dir);}}, {name:'personal-accounts',configureServer:accounts,configurePreviewServer:accounts}],
  server: {
    port: 5173,
  },
});
