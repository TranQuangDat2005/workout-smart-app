import { register, fillRequiredProfile } from './register';
import { expect, test } from '@playwright/test';

test('the workspace renders inside the server Content Security Policy', async ({ page }) => {
  // Only the production server sends the policy, so this guards `npm run test:e2e:production`.
  const blocked: string[] = [];
  page.on('console', message => {
    if (/Content Security Policy|Refused to/i.test(message.text())) blocked.push(message.text());
  });

  await register(page);
  await page.getByLabel('Tên hiển thị').fill('CSP Check');
  await fillRequiredProfile(page);
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page.getByRole('heading', { name: 'Danh sách bài tập' })).toBeVisible();

  const views = ['Lịch tập', 'Kho bài tập', 'Lịch sử', 'Thống kê tập', 'Thực đơn', 'Kho thực phẩm', 'Dữ liệu thực phẩm', 'Thống kê', 'Cài đặt', 'Hôm nay'];
  for (const name of views) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-current', 'page');
  }

  expect(blocked, blocked.join('\n')).toEqual([]);
});
