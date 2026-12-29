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
  const planWorkout = page.getByRole('button', { name: 'Thêm bài tập', exact: true });
  await expect(planWorkout).toHaveCSS('background-color', 'rgb(0, 217, 146)');
  await planWorkout.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button',{name:'Đóng',exact:true}).click();
  await page.getByRole('button',{name:'Chỉnh lịch tuần'}).click();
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
  await expect(page.getByRole('navigation',{name:'Truy cập nhanh'})).toHaveCount(0);
  const menuBounds=await menu.boundingBox();
  expect(menuBounds && menuBounds.x<45 && menuBounds.y<45).toBeTruthy();
  await expect(page.getByText('Thao tác nhanh',{exact:true})).toHaveCount(0);
  await expect(page.locator('.web-account button')).toHaveCount(1);
  await expect(page.getByText(/Bật ngoại tuyến|Xóa bản trên máy|Máy chủ HTTPS/)).toHaveCount(0);
  await menu.click();
  for (const name of ['Chỉnh lịch tuần','Đặt hôm nay là ngày nghỉ','Trợ lý AI','Bản đồ cơ']) {
    await expect(page.locator('#workspace-navigation').getByRole('button',{name,exact:true})).toBeVisible();
  }
  await expect(page.getByRole('button',{name:'Đăng xuất'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button',{name:'Đăng xuất'})).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('mobile.png'), fullPage: true });

  await menu.click();
  await expect(page.getByRole('complementary', { name: 'Điều hướng chính' })).toBeVisible();
  await expect(page.getByRole('button',{name:'Hôm nay',exact:true})).toHaveAttribute('aria-current','page');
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
    const menu = page.getByRole('button',{name:'Mở điều hướng'});
    const navItems = page.locator('.premium-nav button[data-view]');
    await expect(navItems).toHaveCount(11);
    const count = await navItems.count();
    for (let index = 0; index < count; index += 1) {
      if (mobile) await menu.click();
      const item = navItems.nth(index);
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
  await page.getByRole('button',{name:'Bộ lọc',exact:true}).click();
  for (const width of [1280,360]) {
    await page.setViewportSize({width,height:720});
    const selects = page.locator('.exercise-library-fields').getByRole('combobox');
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

test('week preview, muscle picker and draft survive a change in viewport',async ({page})=>{
  await onboard(page);
  await page.setViewportSize({width:390,height:820});
  await page.getByRole('button',{name:'Mở điều hướng'}).click();
  await page.getByRole('button',{name:'Lịch tập',exact:true}).click();
  await page.getByRole('button',{name:'Lộ trình',exact:true}).click();
  await expect(page.locator('.timeline details')).toHaveCount(4);
  await page.locator('.timeline summary').first().click();
  await page.setViewportSize({width:1280,height:800});
  await expect(page.locator('.timeline details[open]')).toHaveCount(1);
  await page.getByRole('button',{name:'Kho bài tập',exact:true}).click();
  await page.getByRole('button',{name:'Nhóm cơ',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Chọn nhóm cơ'})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByText('Tạo bài tập tùy chỉnh',{exact:true}).click();
  const name=page.getByLabel('Tên bài tập',{exact:true});
  await name.fill('Nháp chưa lưu');
  await page.setViewportSize({width:360,height:740});
  await expect(name).toHaveValue('Nháp chưa lưu');
  await expect(name).toBeVisible();
  await expect(page.getByRole('button',{name:'Mở điều hướng'})).toBeVisible();
  await expect(page.locator('.premium-sidebar')).toBeHidden();
});

test('burger closes via the close button, backdrop or selection and collapses on desktop',async({page})=>{
 await onboard(page);
 const toggle=page.locator('.workspace-menu');
 const drawer=page.locator('#workspace-navigation');
 await toggle.click();
 await expect(drawer).toBeHidden();
 await toggle.click();
 await expect(drawer).toBeVisible();
 await page.setViewportSize({width:390,height:844});
 await toggle.click();
 await page.getByRole('button',{name:'Đóng điều hướng'}).click();
 await expect(drawer).toBeHidden();
 await expect(toggle).toBeFocused();
 await toggle.click();
 await page.locator('.navigation-backdrop').click({position:{x:370,y:200}});
 await expect(drawer).toBeHidden();
 await toggle.click();
 await page.getByRole('button',{name:'Thực đơn',exact:true}).click();
 await expect(drawer).toBeHidden();
 await expect(page.locator('.nutrition-toolbar')).toBeVisible();
 await toggle.click();
 await page.setViewportSize({width:1200,height:780});
 await expect(page.locator('.navigation-backdrop')).toHaveCount(0);
 await expect(drawer).toBeVisible();
});
