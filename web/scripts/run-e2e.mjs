import {testDatabase} from '../../backend/web/test-database.mjs';
import { spawn } from 'node:child_process';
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

const runner = spawn(
  process.execPath,
  ['./node_modules/@playwright/test/cli.js', 'test', '--project=chromium'],
  {
    env: { ...process.env, WORKOUTSMART_E2E_EXTERNAL_SERVER: '1' },
    stdio: 'inherit',
  },
);

const exitCode = await new Promise((resolve, reject) => {
  runner.once('error', reject);
  runner.once('exit', code => resolve(code ?? 1));
});

await server.close();
await database.close();
process.exitCode = exitCode;
