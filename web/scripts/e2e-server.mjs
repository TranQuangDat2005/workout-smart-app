import { createServer } from 'vite';

process.env.WORKOUTSMART_DATABASE = ':memory:';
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
  process.exit(0);
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
