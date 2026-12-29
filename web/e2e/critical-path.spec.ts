import { register, fillRequiredProfile } from './register';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('onboarding, schedule mutation, reload persistence, and accessibility', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await register(page);

  await expect(page.getByRole('heading', { name: 'Thiết lập hồ sơ cá nhân' })).toBeVisible();
  await page.getByLabel('Tên hiển thị').fill('Gate E Browser');
  await fillRequiredProfile(page);
  await page.getByRole('button', { name: 'Bắt đầu' }).click();

  await expect(page.getByText('Gate E Browser', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Danh sách bài tập' })).toBeVisible();

  await page.getByRole('button', { name: 'Kho bài tập' }).click();
  await page.getByText('Tạo bài tập tùy chỉnh',{exact:true}).click();
  await page.getByLabel('Tên bài tập').fill('Chống đẩy');
  await page.getByRole('textbox', { name: 'Nhóm cơ', exact: true }).fill('Ngực');
  await page.getByRole('textbox', { name: 'Dụng cụ', exact: true }).fill('Cơ thể');
  await page.getByRole('button', { name: 'Tạo bài tập' }).click();
  await page.getByRole('button', { name: 'Lịch tập', exact: true }).click();
  await page.getByRole('button', { name: 'Thứ hai' }).click();
  await page.getByRole('button', { name: 'Thêm bài tập từ kho' }).click();
  await page.getByText('Chống đẩy', { exact: true }).last().click();
  const mondayCard = page.locator('.schedule-day-card');
  const plannedExercise = mondayCard.getByRole('listitem').filter({ hasText: 'Chống đẩy' });
  await expect(plannedExercise).toBeVisible();
  const labels = plannedExercise.locator('label');
  await expect(labels).toHaveCount(3);
  for (const label of await labels.all()) {
    await expect(label).toHaveCSS('display', 'grid');
    await expect(label).toHaveCSS('row-gap', '8px');
  }

  const snapshot = await (await page.request.get('/api/account/state')).json();
  const persisted = JSON.parse(snapshot.documents['workoutsmart.web.schedule.v2']) as {
    schemaVersion:number;
    defaultWeek:{days:Array<{exercises:Array<{exerciseId:string}>}>};
    library:Array<{id:string; name:string}>;
  };
  expect(persisted.schemaVersion).toBe(2);
  const library = persisted.library;
  const createdId = library.find(item => item.name === 'Chống đẩy')?.id;
  expect(createdId).toBeTruthy();
  expect(persisted?.defaultWeek?.days?.some(day => day.exercises?.some(exercise => exercise.exerciseId === createdId))).toBe(true);

  await page.reload();
  await expect(page.getByText('Gate E Browser', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Lịch tập', exact: true }).click();
  await page.getByRole('button', { name: 'Thứ hai' }).click();
  await expect(page.locator('.schedule-day-card')
    .getByRole('listitem').filter({ hasText: 'Chống đẩy' })).toBeVisible();

  const accessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const severeViolations = accessibility.violations.filter(
    violation => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(severeViolations, JSON.stringify(severeViolations, null, 2)).toEqual([]);
  expect(pageErrors, pageErrors.join('\n')).toEqual([]);
});
