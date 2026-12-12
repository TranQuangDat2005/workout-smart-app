import { type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export async function register(page:Page) {
  const credentials = {email:randomUUID()+'@example.test',password:'integration test password'};
  await page.goto('/');
  await page.getByRole('button',{name:'Tạo tài khoản'}).click();
  await page.getByLabel('Email',{exact:true}).fill(credentials.email);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(credentials.password);
  await page.getByRole('button',{name:'Đăng ký',exact:true}).click();
  await page.getByLabel('Tên hiển thị').waitFor();
  return credentials;
}
