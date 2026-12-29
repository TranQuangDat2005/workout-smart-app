import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import { register, fillRequiredProfile } from './register';

async function completeOneSet(page: Page) {
  await register(page);
  await page.getByLabel('Tên hiển thị').fill('E2E Thống kê tập');
  await fillRequiredProfile(page);
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.getByRole('button', { name: 'Kho bài tập' }).click();
  await page.getByText('Tạo bài tập tùy chỉnh',{exact:true}).click();
  await page.getByLabel('Tên bài tập').fill('Chống đẩy');
  await page.getByRole('textbox', { name: 'Nhóm cơ', exact: true }).fill('Ngực');
  await page.getByRole('textbox', { name: 'Dụng cụ', exact: true }).fill('Cơ thể');
  await page.getByRole('button', { name: 'Tạo bài tập' }).click();
  await page.getByRole('button', { name: 'Lịch tập', exact: true }).click();
  await page.getByRole('button', { name: 'Thêm bài tập từ kho' }).click();
  await page.getByText('Chống đẩy', { exact: true }).last().click();
  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await page.getByRole('button', { name: 'Bắt đầu tập' }).click();

  const exercise = page.locator('article.session-exercise').filter({
    has: page.getByRole('heading', { name: 'Chống đẩy' }),
  });
  await exercise.getByLabel('Số lần thực tế').fill('10');
  await exercise.getByLabel('Tạ (kg)').fill('20');
  await exercise.getByRole('button', { name: 'Hoàn thành hiệp 1' }).click();
  await expect(exercise.getByText(/Hiệp 1: 10 lần · 20 kg/)).toBeVisible();
  await page.getByRole('button', { name: 'Bỏ qua', exact: true }).click();
  await page.getByRole('button', { name: 'Kết thúc buổi' }).click();
  await expect(page.getByRole('heading', { name: 'Lịch sử buổi tập' })).toBeVisible();
}

test('workout statistics show volume, streak, adherence, weight and personal records', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await completeOneSet(page);

  await page.getByRole('button', { name: 'Thống kê tập', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Thống kê tập luyện' })).toBeVisible();
  const card = (label: string) => page.locator('.stats-grid article').filter({ hasText: label }).locator('strong');
  await expect(card('Buổi đã hoàn thành')).toHaveText('1');
  await expect(card('Hiệp đã tập')).toHaveText('1');
  await expect(card('Tổng khối lượng')).toHaveText('200 kg');
  await expect(card('Chuỗi hiện tại (tuần)')).toHaveText('0');
  await expect(page.getByText('100% · 1 trên 1 buổi đã bắt đầu')).toBeVisible();
  // On a desktop viewport the five summary cards share one row.
  const cardTops = await page.locator('.stats-grid article').evaluateAll((cards) => cards.map((card) => Math.round(card.getBoundingClientRect().top)));
  expect(cardTops).toHaveLength(5);
  expect(new Set(cardTops).size).toBe(1);

  const weight = page.getByRole('list', { name: 'Cân nặng trong khoảng' });
  await expect(weight.getByText('Cân nặng đầu kỳ').locator('..')).toContainText('70 kg');
  await expect(weight.getByText('Cân nặng cuối kỳ').locator('..')).toContainText('70 kg');
  await expect(weight.getByText('Chênh lệch').locator('..')).toContainText('không đổi');

  // One set of 10 reps at 20 kg: weight PR 20 kg and Epley e1RM 26.7 kg.
  const record = page.getByRole('row').filter({ hasText: 'Chống đẩy' });
  await expect(record).toContainText('20 kg × 10 lần');
  await expect(record).toContainText('26,7 kg');
  await expect(record).toContainText('từ 20 kg × 10 lần');

  const accessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const severeViolations = accessibility.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(severeViolations, JSON.stringify(severeViolations, null, 2)).toEqual([]);

  // The populated page must also fit a narrow phone screen, records table included.
  await page.screenshot({ path: testInfo.outputPath('workout-statistics-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 360, height: 560 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expect(page.getByRole('table')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('workout-statistics-mobile.png'), fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.reload();
  await page.getByRole('button', { name: 'Thống kê tập', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Chống đẩy' })).toContainText('26,7 kg');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('workout statistics ask for a valid custom range before showing results', async ({ page }) => {
  await completeOneSet(page);
  await page.getByRole('button', { name: 'Thống kê tập', exact: true }).click();
  await page.getByLabel('Khoảng thống kê').selectOption('custom');
  await expect(page.getByText('Chọn ngày bắt đầu và ngày kết thúc.')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByLabel('Từ ngày thống kê').fill('2020-01-02');
  await page.getByLabel('Đến ngày thống kê').fill('2020-01-01');
  await expect(page.getByRole('alert')).toHaveText('Ngày bắt đầu phải trước hoặc cùng ngày kết thúc.');
  await page.getByLabel('Từ ngày thống kê').fill('2020-01-01');
  await expect(page.getByText('Chưa có buổi tập nào bắt đầu trong khoảng này.')).toBeVisible();
  await expect(page.getByText('Chưa có cân nặng nào được ghi trong khoảng này.')).toBeVisible();
  await expect(page.getByText('Chưa có hiệp tập với tạ nào trong khoảng này.')).toBeVisible();
});
