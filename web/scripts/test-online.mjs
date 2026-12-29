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
  await completeProfile(page, 'Web test');
  await page.locator('.today-hero').waitFor();
  assert.equal(await page.getByText(/Bật ngoại tuyến|Xóa bản trên máy/).count(), 0);
  const headers = { 'Content-Type': 'application/json', 'X-Workout-Request': '1' };
  const login = await fetch(base + '/api/account/login', {
    method: 'POST',
    headers,
    body: JSON.stringify({ email, password }),
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const read = async () =>
    (await fetch(base + '/api/account/state', { headers: { cookie } })).json();
  const { version, documents } = await read();
  const key = 'workoutsmart.web.profile.v1';
  assert.equal(JSON.parse(documents[key]).displayName, 'Web test');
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
  await page.reload();
  await page.getByText('Remote test', { exact: false }).first().waitFor();
  // Simulate the command boundary to test the Tauri UI independently of a platform webview.
  const device = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const native = await device.newPage();
  native.setDefaultTimeout(10000);
  let configured = false;
  let nativeCookie = '';
  await native.exposeFunction('invokeTest', async (command, args) => {
    if (command === 'service_origin') {
      if (!configured) throw Error('Service unavailable');
      return 'https://fit.example.org';
    }
    assert.equal(command, 'account_request');
    assert.ok(!('origin' in args));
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
  await native.getByRole('alert').waitFor();
  assert.equal(await native.locator('input').count(), 0);
  configured = true;
  await native.getByRole('button', { name: 'Thử lại' }).click();
  await native.getByLabel('Email', { exact: true }).fill(email);
  await native.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await native.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await native.getByRole('button', { name: 'Mở điều hướng' }).click();
  await native.getByText('Remote test', { exact: true }).waitFor();
  assert.equal(
    await native.getByText(/Xóa bản trên máy|Bật ngoại tuyến|Máy chủ HTTPS|Kết nối web/).count(),
    0,
  );
  await native.getByRole('button', { name: 'Bản đồ cơ' }).click();
  await native.locator('.muscle-browser svg').waitFor();
  console.log('Shared web profile, operator configuration, native sign-in and muscle map passed.');
} finally {
  await browser?.close();
  child.kill();
  await db.close();
}
