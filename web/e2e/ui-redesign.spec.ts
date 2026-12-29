import { register, fillRequiredProfile } from './register';
import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

async function onboard(page: Page) {
  await register(page);
  await page.getByLabel('Tên hiển thị').fill('Đạt');
  await fillRequiredProfile(page);
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page.getByRole('heading', { name: 'Tổng quan hôm nay', exact: true })).toBeVisible();
}

test('premium shell is accessible and responsive on desktop and mobile', async ({ page }, testInfo) => {
  const errors: string[] = [];
  const externalRequests: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith('http://127.0.0.1:4173/')) externalRequests.push(request.url());
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await onboard(page);

  await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hôm nay', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 16, 16)');
  const planWorkout = page.getByRole('button', { name: 'Lên lịch tập', exact: true });
  await expect(planWorkout).toHaveCSS('background-color', 'rgb(0, 217, 146)');
  await planWorkout.click();
  await expect(page.getByRole('heading', { name: 'Lịch tuần mặc định' })).toBeVisible();
  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Lịch tập', exact: true }).locator('svg')).toHaveAttribute('aria-hidden', 'true');
  expect(await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some(font => font.family === 'Inter Variable' && font.status === 'loaded');
  })).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('desktop.png'), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  const menu = page.getByRole('button', { name: 'Mở điều hướng' });
  await expect(menu).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator('#workspace-navigation')).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('mobile.png'), fullPage: true });

  await menu.click();
  await expect(page.getByRole('complementary', { name: 'Điều hướng chính' })).toBeVisible();
  await page.waitForTimeout(300);
  const openDrawer = await page.getByRole('complementary', { name: 'Điều hướng chính' }).boundingBox();
  expect(openDrawer && openDrawer.x >= 0 && openDrawer.width >= 280).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('mobile-menu.png'), fullPage: true });
  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  expect(errors).toEqual([]);
  expect(externalRequests).toEqual([]);
});

test('all workspace views fit the available width', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  await onboard(page);
  const errors: string[] = [];
  page.on('pageerror',error=>errors.push(error.message));
  for (const width of [360, 800, 1000]) {
    await page.setViewportSize({ width, height: width === 360 ? 560 : 844 });
    const mobile = width < 900;
    const menu = page.locator('.mobile-topbar .icon-button').first();
    const navItems = page.locator('.nav-item');
    const count = await navItems.count();
    for (let index = 0; index < count; index += 1) {
      if (mobile) await menu.click();
      const item = page.locator('.nav-item').nth(index);
      await expect(item).toBeVisible();
      await item.click();
      if (mobile) await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('.workspace-main')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      if (width !== 800) {
        await page.screenshot({path:testInfo.outputPath(`view-${width}-${index+1}.png`),fullPage:true,animations:'disabled'});
      }
      const adjacentPanels = page.locator('.workspace-main > .llm-settings + .panel, .workspace-main > .pantry-inventory + .panel');
      if (await adjacentPanels.count()) {
        await expect(adjacentPanels).toHaveCSS('margin-top',width === 360 ? '16px' : '24px');
      }
    }
  }
  expect(errors).toEqual([]);
});

test('exercise filter labels have room above their select controls', async ({page}) => {
  await onboard(page);
  await page.getByRole('button',{name:'Kho bài tập',exact:true}).click();
  for (const width of [1280,360]) {
    await page.setViewportSize({width,height:720});
    const selects = page.locator('section').filter({has:page.getByRole('heading',{name:'Bộ lọc',exact:true})}).getByRole('combobox');
    await expect(selects).toHaveCount(3);
    const gaps = await selects.evaluateAll(controls => controls.map(control => {
      const label = control.closest('label')!;
      const text = document.createRange();
      text.selectNode(label.firstChild!);
      return Math.round(control.getBoundingClientRect().top - text.getBoundingClientRect().bottom);
    }));
    expect(gaps.every(gap => gap >= 8)).toBe(true);
  }
});

test('sign-in and registration separate the form from the alternate action', async ({page}) => {
  await page.setViewportSize({width:360,height:560});
  await page.goto('/');
  for (const width of [1280,360]) {
    await page.setViewportSize({width,height:720});
    const login = await page.getByRole('button',{name:'Đăng nhập',exact:true}).boundingBox();
    const create = await page.getByRole('button',{name:'Tạo tài khoản'}).boundingBox();
    expect(create!.y - (login!.y + login!.height)).toBe(16);
    await page.getByRole('button',{name:'Tạo tài khoản'}).click();
    const submit = await page.getByRole('button',{name:'Đăng ký',exact:true}).boundingBox();
    const alternate = await page.getByRole('button',{name:'Đã có tài khoản'}).boundingBox();
    expect(alternate!.y - (submit!.y + submit!.height)).toBe(16);
    await page.getByRole('button',{name:'Đã có tài khoản'}).click();
  }
});
