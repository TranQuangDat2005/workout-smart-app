import { chromium } from 'playwright';
import { testDatabase } from '../../backend/web/test-database.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

async function completeProfile(page, name) {
  await page.getByLabel('Tên hiển thị').fill(name);
  await page.getByLabel('Tuổi').fill('30');
  await page.getByLabel('Giới tính sinh học').selectOption('male');
  await page.getByLabel('Chiều cao (cm)').fill('170');
  await page.getByLabel('Cân nặng (kg)').fill('70,5');
  await page.getByLabel('Mức vận động').selectOption('moderate');
  await page.getByLabel('Mục tiêu chính').selectOption('maintain');
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
}

const db = await testDatabase();
const child = spawn(
  process.execPath,
  [fileURLToPath(new URL('../../backend/web/start.mjs', import.meta.url))],
  {
    env: { ...process.env, DATABASE_URL: db.url, HOST: '127.0.0.1', PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  },
);
let browser;
try {
  const line = await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(() => {
      throw Error('Server failed');
    }),
  ]);
  const base = 'http://127.0.0.1:' + String(line[0]).match(/port: (\d+)/)[1];
  browser = await chromium.launch(process.env.EDGE_TEST ? { channel: 'msedge' } : {});
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('dialog', (dialog) => dialog.accept());
  page.on('pageerror', (error) => console.error(error.message));
  const email = randomUUID() + '@example.test';
  const password = 'Offline test account';
  await page.goto(base);
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await page.getByText('Bật ngoại tuyến', { exact: true }).click();
  await page.getByText('Đã đồng bộ', { exact: true }).waitFor();
  await context.setOffline(true);
  await page.reload();
  await completeProfile(page, 'Offline test');
  await page.getByRole('button', { name: 'Cài đặt', exact: true }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Cài đặt', exact: true }).waitFor();
  const headers = { 'Content-Type': 'application/json', 'X-Workout-Request': '1' };
  const login = await fetch(base + '/api/account/login', {
    method: 'POST',
    headers,
    body: JSON.stringify({ email, password }),
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const read = async () =>
    (await fetch(base + '/api/account/state', { headers: { cookie } })).json();
  assert.equal((await read()).version, 0);
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Đồng bộ', exact: true }).click();
  await page.getByText('Đã đồng bộ', { exact: true }).waitFor();
  const { version, documents } = await read();
  const key = 'workoutsmart.web.profile.v1';
  assert.equal(JSON.parse(documents[key]).displayName, 'Offline test');
  assert.equal(JSON.parse(documents[key]).weightKg, 70.5);
  const changes = {
    [key]: JSON.stringify({ ...JSON.parse(documents[key]), displayName: 'Remote test' }),
  };
  const result = await fetch(base + '/api/account/state', {
    method: 'POST',
    headers: { ...headers, cookie },
    body: JSON.stringify({ email, version, changes }),
  });
  assert.equal(result.status, 200);
  await page.getByRole('button', { name: 'Đồng bộ', exact: true }).click();
  await page.getByRole('button', { name: 'Tải lại', exact: true }).click();
  await page.getByText('Remote test', { exact: false }).first().waitFor();
  // Simulate the command boundary to test the Tauri UI independently of a platform webview.
  const device = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const native = await device.newPage();
  native.setDefaultTimeout(10000);
  let snapshot = null;
  let nativeCookie = '';
  await native.exposeFunction('invokeTest', async (command, args) => {
    if (command === 'load_snapshot') return snapshot;
    if (command === 'save_snapshot') {
      assert.equal(args.previous, snapshot);
      snapshot = args.body;
      return;
    }
    assert.equal(command, 'account_request');
    assert.equal(args.origin, 'https://fit.example.org');
    const response = await fetch(base + '/api/account/' + args.route, {
      method: args.body ? 'POST' : 'GET',
      headers: { ...headers, cookie: nativeCookie },
      body: args.body ? JSON.stringify(args.body) : undefined,
    });
    if (response.headers.has('set-cookie'))
      nativeCookie = response.headers.get('set-cookie').split(';')[0];
    return { status: response.status, data: await response.json() };
  });
  await native.addInitScript(() => {
    window.__TAURI_INTERNALS__ = { invoke: window.invokeTest };
  });
  await native.goto(base);
  await native.getByText('Dùng offline trước', { exact: true }).click();
  await completeProfile(native, 'Guest');
  await native.getByRole('button', { name: 'Mở điều hướng', exact: true }).waitFor();
  await native.reload();
  await native.getByRole('button', { name: 'Mở điều hướng' }).waitFor(); assert.ok(snapshot.includes('Guest'));
  await native.getByRole('button', { name: 'Kết nối web' }).click();
  native.on('dialog', (dialog) => dialog.accept());
  await native.getByLabel('Máy chủ HTTPS').fill('https://fit.example.org');
  await native.getByLabel('Email', { exact: true }).fill(email);
  await native.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await native.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await native.getByText('Giữ bản trên web', { exact: true }).click();
  await native.getByRole('button', { name: 'Tải lại', exact: true }).click();
  await native.getByRole('button', { name: 'Mở điều hướng' }).waitFor(); assert.ok(snapshot.includes('Remote test'));
  console.log('Offline guest, account binding and explicit conflict resolution passed.');
  console.log('Offline reload, durable writes, upload and download passed.');
} finally {
  await browser?.close();
  child.kill();
  await db.close();
}
