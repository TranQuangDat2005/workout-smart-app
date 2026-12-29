// Run against a production build with a fresh in-memory Tauri bridge. No server or phone required.
import { chromium, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('../dist', import.meta.url));
const output = process.env.ANDROID_UI_SHOTS;
if (output) fs.mkdirSync(output, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    ...(process.env.EDGE_TEST ? { channel: 'msedge' } : {}),
  });
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Mobile; wv) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36',
    viewport: { width: 375, height: 812 },
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  try {
    await page.route('**/*', (r) => {
      const url = new URL(r.request().url());
      const file = path.resolve(dir, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
      if (url.origin !== 'http://tauri.localhost' || !file.startsWith(dir) || !fs.existsSync(file))
        return r.abort();
      return r.fulfill({ path: file });
    });
    const account = {
      email: 'android@example.test',
      version: 0,
      documents: {},
      assistant: { providers: [] },
    };
    await page.exposeFunction('invokeTest', async (command, args) => {
      if (command === 'service_origin') return 'https://fit.example.org';
      if (command !== 'account_request' || args.route !== 'state')
        throw Error('Unexpected command: ' + command);
      if (args.body) {
        Object.assign(account.documents, args.body.changes);
        account.version++;
      }
      return { status: 200, data: account };
    });
    await page.addInitScript(() => {
      window.__TAURI_INTERNALS__ = { invoke: window.invokeTest };
    });

    const pages = [
      'Hôm nay',
      'Lịch tập',
      'Kho bài tập',
      'Lịch sử',
      'Thống kê tập',
      'Thực đơn',
      'Kho thực phẩm',
      'Dữ liệu thực phẩm',
      'Thống kê',
      'Cài đặt',
    ];
    const size = (width) => page.setViewportSize({ width, height: width <= 400 ? 812 : 890 });
    const widths = [360, 390, 412];
    const snap = async (n) => {
      await page.waitForTimeout(130);
      const data = await page.evaluate(() => ({
        diff: document.documentElement.scrollWidth - window.innerWidth,
        bad: [...document.querySelectorAll('button,input,textarea,select,summary')]
          .filter((e) => {
            if (e.closest('details:not([open])') && !e.closest('summary')) return false;
            let r = e.getBoundingClientRect();
            return r.width && r.height && r.x >= 0 && r.x < innerWidth && r.right > innerWidth + 2;
          })
          .map((e) => e.textContent.slice(0, 30)),
      }));
      if (data.diff > 1 || data.bad.length) errors.push([n, data]);
      if (output) await page.screenshot({ path: path.join(output, n + '.png') });
    };
    const nav = async (i) => {
      await button('Mở điều hướng').click();
      await page
        .locator('.premium-nav')
        .getByRole('button', { name: pages[i], exact: true })
        .click();
      await page.waitForTimeout(95);
    };

    await page.goto('http://tauri.localhost/');
    await page.getByLabel('Tên hiển thị').waitFor();
    await snap('profile');
    for (const [k, v] of [
      ['Tên hiển thị', 'Minh Anh'],
      ['Tuổi', '29'],
      ['Chiều cao (cm)', '170'],
      ['Cân nặng (kg)', '63'],
    ])
      await page.getByLabel(k, { exact: true }).fill(v);
    for (const [k, v] of [
      ['Giới tính sinh học', 'female'],
      ['Mức vận động', 'moderate'],
      ['Mục tiêu chính', 'maintain'],
    ])
      await page.getByLabel(k, { exact: true }).selectOption(v);
    await button('Bắt đầu').click();
    await page.locator('.today-hero').waitFor();
    await snap('empty');
    await button('Thêm bài tập').click();
    await button('Đóng').click();
    await nav(1);
    await button('Thêm bài tập từ kho').click();
    await snap('picker');

    for (const [i, fields] of [
      ['Đẩy ngực trên ghế', 'Ngực', 'Tạ đơn'],
      ['Kéo xô', 'Lưng', 'Máy kéo'],
      ['Đẩy vai', 'Vai', 'Tạ đơn'],
      ['Cuốn tay trước', 'Tay', 'Tạ đòn'],
    ].entries()) {
      if (i) await button('Thêm bài tập từ kho').click();
      await button('Tạo bài tập mới').click();
      for (const [k, label] of ['Tên bài tập', 'Nhóm cơ', 'Dụng cụ'].entries())
        await page
          .locator('.exercise-picker-create')
          .getByLabel(label, { exact: true })
          .fill(fields[k]);
      await button('Lưu và thêm vào lịch').click();
      await expect(page.locator('.plan-row')).toHaveCount(i + 1);
    }
    for (const width of widths) {
      await size(width);
      for (let i = 0; i < pages.length; i++) {
        await nav(i);
        await snap(width + 'p' + i);
        if (i === 1) {
          await button('Lộ trình').click();
          await snap(width + 'weeks');
          await page.locator('.timeline summary').first().click();
          await snap(width + 'expanded');
          await button('Lịch tuần').click();
        }
        if (i === 2) {
          await button('Nhóm cơ').click();
          await page.locator('.muscles button').filter({ hasText: 'Ngực' }).click();
          await expect(page.locator('.library-grid article')).toHaveCount(1);
          await snap(width + 'map');
          await button('Xem 1 bài tập').click();
          await page.getByRole('button', { name: /Xóa bộ lọc/ }).click();
        }
      }
      await button('Mở điều hướng').click();
      await button('Bản đồ cơ').click();
      await page.locator('.muscles button').filter({ hasText: 'Ngực' }).click();
      await expect(page.locator('.muscle-results li')).toHaveCount(1);
      await snap(width + 'body');
      await button('Xem trong kho').click();
      await expect(page.locator('.library-grid article')).toHaveCount(1);
      await nav(0);
      await button('Mở điều hướng').click();
      await button('Trợ lý AI').click();
      await page.locator('.chat-input textarea').waitFor();
      await snap(width + 'chat');
      await page.setViewportSize({ width, height: 395 });
      await page.locator('.chat-input textarea').focus();
      await snap(width + 'keyboard');
      await expect(page.locator('.chat-send').first()).toBeInViewport({ ratio: 0.9 });
      await size(width);

      await page.keyboard.press('Escape');
      if (await page.locator('.assistant-panel').isVisible())
        await page.locator('.assistant-panel-tools button').last().click();
    }
    await size(375);
    await nav(5);
    await page.locator('.nutrition-toolbar').waitFor();
    await nav(0);
    await page.locator('.home-week button').first().click();
    await expect(page.locator('.schedule-day-tabs button').first()).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await nav(0);
    await page.locator('.today-hero button.primary').click();
    await page.locator('.session-page').waitFor();
    await snap('workout');
    await page.getByLabel('Tạ (kg)', { exact: true }).first().fill('20');
    await button('Tăng 0.5 kg').first().click();
    await button('Tăng 1 lần').first().click();
    await snap('filled');
    await button('Hoàn thành hiệp 1').first().click();
    await page.locator('.rest-banner').first().waitFor();
    await snap('logged');
    await page.reload();
    await button('Tiếp tục buổi tập').click();
    await page
      .getByText(/Hiệp 1: 11 lần · 20.5 kg/)
      .first()
      .waitFor();
    await button('Kết thúc buổi').click();
    await nav(0);
    for (const value of ['22', '21', '23', '25', '25.5']) {
      await button('Bắt đầu tập').click();
      await page.getByLabel('Tạ (kg)', { exact: true }).first().fill(value);
      await button('Hoàn thành hiệp 1').first().click();
      await page.locator('.rest-banner').first().waitFor();
      await button('Kết thúc buổi').click();
      await nav(0);
    }
    await size(390);
    await button('Bắt đầu tập').click();
    await page.getByLabel('Tạ (kg)', { exact: true }).first().fill('26');
    await expect(page.locator('.weight-trend svg').first()).toHaveAccessibleName(
      /20.5, 22, 21, 23, 25, 25.5/,
    );
    await page.getByLabel('Tạ (kg)', { exact: true }).first().blur();
    await snap('trend');
    console.log('Android Tauri UI errors', JSON.stringify(errors));
    if (errors.length) process.exitCode = 1;
  } catch (e) {
    console.log(e.message, errors);
    if (output) await page.screenshot({ path: path.join(output, 'Fail.png') });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
