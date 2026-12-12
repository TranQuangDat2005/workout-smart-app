import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { openAccounts } from '../backend/web/runtime.mjs';
import type { ViteDevServer, PreviewServer } from 'vite';

function accounts(server: ViteDevServer | PreviewServer) {
  const api = openAccounts(false);
  server.httpServer?.once('close',api.close);
  server.middlewares.use((req,res,next) => {
    if (req.url?.startsWith('/api/account/')) void api.handle(req,res);
    else next();
  });
}

export default defineConfig({
  plugins: [react(), {name:'personal-accounts',configureServer:accounts,configurePreviewServer:accounts}],
  server: {
    port: 5173,
  },
});
