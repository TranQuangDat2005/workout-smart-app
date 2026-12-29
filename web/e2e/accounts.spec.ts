import {expect,test} from '@playwright/test';
import { register, fillRequiredProfile } from './register';

test('switching users hides the previous profile and another device restores it', async ({page,browser,baseURL}) => {
  const owner = await register(page);
  await page.getByLabel('Tên hiển thị').fill('Hồ sơ thứ nhất');
  await fillRequiredProfile(page);
  await page.getByRole('button',{name:'Bắt đầu'}).click();
  await expect(page.getByText('Hồ sơ thứ nhất',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Đăng xuất'}).click();
  await expect(page.getByRole('heading',{name:'Đăng nhập'})).toBeVisible();
  await register(page);
  await expect(page.getByLabel('Tên hiển thị')).toHaveValue('');
  const secondDevice = await browser.newContext({baseURL});
  try {
    const phone = await secondDevice.newPage();
    await phone.goto('/');
    await phone.getByLabel('Email',{exact:true}).fill(owner.email);
    await phone.getByLabel('Mật khẩu',{exact:true}).fill(owner.password);
    await phone.getByRole('button',{name:'Đăng nhập',exact:true}).click();
    await expect(phone.getByText('Hồ sơ thứ nhất',{exact:true})).toBeVisible();
  } finally { await secondDevice.close(); }
});
