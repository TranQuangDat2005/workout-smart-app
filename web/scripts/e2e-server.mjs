import {testDatabase} from '../../backend/web/test-database.mjs';
import { createServer } from 'vite';

const database = await testDatabase();
process.env.DATABASE_URL = database.url;
const server = await createServer({
  server: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
});

await server.listen();

async function stop() {
  await server.close();
  await database.close();
  process.exit(0);
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
