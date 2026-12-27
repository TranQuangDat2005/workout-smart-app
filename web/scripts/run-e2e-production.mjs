import {testDatabase} from '../../backend/web/test-database.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

// Runs the Chromium journeys against the built bundle served by backend/web/start.mjs,
// so the real security headers and static serving are covered too. Run after `npm run build`.
const database = await testDatabase();
const server = spawn(process.execPath,[fileURLToPath(new URL('../../backend/web/start.mjs', import.meta.url))],{
  env: {...process.env,HOST:'127.0.0.1',PORT:'4173',DATABASE_URL:database.url},
  stdio: ['ignore','pipe','pipe'],
});
let output = '';
server.stdout.on('data',chunk => { output += chunk; });
server.stderr.on('data',chunk => { output += chunk; });

await new Promise((resolve,reject) => {
  const timer = setTimeout(() => reject(new Error('Server production không khởi động được:\n' + output)), 30000);
  server.stdout.on('data',chunk => { if (String(chunk).includes('listening on')) { clearTimeout(timer); resolve(); } });
  server.once('exit',code => { clearTimeout(timer); reject(new Error(`Server production đã thoát (${code}):\n` + output)); });
});

const runner = spawn(process.execPath,['./node_modules/@playwright/test/cli.js','test','--project=chromium'],{
  env: {...process.env,WORKOUTSMART_E2E_EXTERNAL_SERVER:'1'},
  stdio: 'inherit',
});
const exitCode = await new Promise((resolve,reject) => {
  runner.once('error',reject);
  runner.once('exit',code => resolve(code ?? 1));
});

if (server.exitCode === null) { server.kill(); await once(server,'exit'); }
await database.close();
process.exitCode = exitCode;
