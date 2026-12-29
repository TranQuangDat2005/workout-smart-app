import { expect, test } from '@playwright/test';
import { register, fillRequiredProfile } from './register';

const key = 'e2e-user-key-for-groq-0001';

test('a user key lives in the browser, reaches the assistant with each question and can be removed', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // The assistant call is intercepted so no real provider is contacted.
  let sent: Record<string, unknown> | undefined;
  await page.route('**/api/account/assistant', async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ json: { text: 'Mở mục Lịch tập.' } });
  });

  await register(page);
  await page.getByLabel('Tên hiển thị').fill('E2E Khóa AI');
  await fillRequiredProfile(page);
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();

  const groq = page.getByRole('list', { name: 'Trạng thái nhà cung cấp' }).getByRole('listitem').filter({ hasText: 'Groq' });
  await expect(groq).toContainText('Chưa cấp khóa');
  await groq.getByText('Kết nối',{exact:true}).click();
  await expect(groq.getByLabel('Khóa API Groq')).toHaveAttribute('type', 'password');

  await groq.getByLabel('Khóa API Groq').fill('has spaces inside');
  await groq.getByRole('button', { name: 'Lưu khóa' }).click();
  await expect(page.getByRole('alert')).toHaveText('Khóa API phải có 8 đến 512 ký tự và không chứa khoảng trắng.');

  await groq.getByLabel('Khóa API Groq').fill(key);
  await groq.getByRole('button', { name: 'Lưu khóa' }).click();
  await expect(page.getByRole('status')).toHaveText('Đã lưu khóa của bạn cho Groq trên trình duyệt này.');
  await expect(groq).toContainText('Đang dùng khóa của bạn trên trình duyệt này');
  // Write-only: the key is stored, but never drawn back into the page.
  await expect(groq.getByLabel('Khóa API Groq')).toHaveCount(0);
  await expect(page.getByText(key)).toHaveCount(0);
  const keySlots = await page.evaluate(() => Object.keys(localStorage).filter(name => name.startsWith('workoutsmart.web.ai-key.v1:')));
  expect(keySlots).toHaveLength(1);
  expect(keySlots[0]).toMatch(/^workoutsmart\.web\.ai-key\.v1:[^:]+:groq$/);

  await page.getByRole('button', { name: 'Mở Trợ lý AI', exact: true }).click();
  const mode = page.getByLabel('Chế độ trả lời');
  await expect(mode.locator('option')).toHaveText(['Ngoại tuyến', /^Groq · .+/]);
  await mode.selectOption('groq');
  await expect(page.getByText('Khi bấm Gửi, câu hỏi này được gửi đến Groq.')).toBeVisible();
  await page.getByLabel('Tin nhắn cho trợ lý').fill('Cách mở lịch tập?');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('Mở mục Lịch tập.');
  expect(sent).toMatchObject({ providerId: 'groq', prompt: 'Cách mở lịch tập?', apiKey: key });

  // The key survives a reload on this browser and can be removed again.
  await page.reload();
  await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
  await expect(groq).toContainText('Đang dùng khóa của bạn trên trình duyệt này');
  await groq.getByRole('button', { name: 'Xóa khóa đã lưu' }).click();
  await expect(page.getByRole('status')).toHaveText('Đã xóa khóa của bạn cho Groq.');
  await expect(groq).toContainText('Chưa cấp khóa');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(key);
  expect(errors).toEqual([]);
});
