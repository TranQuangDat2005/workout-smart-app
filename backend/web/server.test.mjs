import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./start.mjs', import.meta.url));

// Runs the real entry point the way `npm start` does and checks what goes over the wire.
async function serve(t, env) {
  const folder = mkdtempSync(join(tmpdir(),'workoutsmart-server-'));
  // Do not leak the test runner's own NODE_TEST_CONTEXT into the server process.
  const {NODE_TEST_CONTEXT, ...parent} = process.env;
  const child = spawn(process.execPath,[script],{
    env: {...parent,HOST:'127.0.0.1',PORT:'0',WORKOUTSMART_DATABASE:join(folder,'accounts.sqlite'),...env},
    stdio: ['ignore','pipe','pipe'],
  });
  let output = '';
  child.stdout.on('data',chunk => { output += chunk; });
  child.stderr.on('data',chunk => { output += chunk; });
  t.after(async()=>{
    if (child.exitCode === null) { child.kill(); await once(child,'exit'); }
    rmSync(folder,{recursive:true,force:true});
  });
  const port = await new Promise((resolve,reject) => {
    const timer = setTimeout(() => reject(new Error('Server không khởi động được:\n' + output)), 20000);
    // The listening line and its AddressInfo can arrive in separate chunks, and
    // console.log may colour the values, so match on the text without ANSI codes.
    child.stdout.on('data',() => {
      const plain = output.replace(/\x1b\[\d+m/g, '');
      const match = plain.includes('listening on') && /port: (\d+)/.exec(plain);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    child.once('exit',code => { clearTimeout(timer); reject(new Error(`Server đã thoát (${code}):\n` + output)); });
  });
  return {base: 'http://127.0.0.1:' + port, log: () => output};
}

test('the web server sends its security headers on static and API routes', async t => {
  const {base} = await serve(t,{});
  const page = await fetch(base + '/');
  assert.equal(page.status,200);
  const policy = page.headers.get('content-security-policy');
  for (const rule of ["default-src 'self'","object-src 'none'","frame-ancestors 'none'","connect-src 'self'"]) {
    assert.ok(policy.includes(rule), rule);
  }
  assert.equal(page.headers.get('x-content-type-options'),'nosniff');
  assert.equal(page.headers.get('x-frame-options'),'DENY');
  // Plain HTTP on loopback must not promise HTTPS.
  assert.equal(page.headers.get('strict-transport-security'),null);
  const api = await fetch(base + '/api/account/state');
  assert.equal(api.status,401);
  assert.equal(api.headers.get('content-security-policy'),policy);
});

test('Strict-Transport-Security is sent only behind HTTPS', async t => {
  const {base} = await serve(t,{WORKOUTSMART_HTTPS:'1',WORKOUTSMART_TRUST_PROXY:'1'});
  const page = await fetch(base + '/');
  assert.equal(page.status,200);
  assert.equal(page.headers.get('strict-transport-security'),'max-age=31536000');
});

test('HTTPS without a trusted proxy warns the operator about the shared login limit', async t => {
  const {base,log} = await serve(t,{WORKOUTSMART_HTTPS:'1'});
  assert.equal((await fetch(base + '/')).status,200);
  assert.match(log(),/WORKOUTSMART_TRUST_PROXY chưa bật/);
});
