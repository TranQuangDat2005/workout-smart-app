import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { accountApi } from './accounts.mjs';

export function openAccounts(secure, assistantOptions, trustProxy = false) {
  const filename = process.env.WORKOUTSMART_DATABASE || join(homedir(),'.workoutsmart-web','accounts.sqlite');
  if (filename !== ':memory:') mkdirSync(dirname(filename), {recursive:true,mode:0o700});
  if (secure && !trustProxy) console.warn('WORKOUTSMART_TRUST_PROXY chưa bật: sau reverse proxy mọi người dùng chung một giới hạn đăng nhập. Xem docs/web-multi-user.md.');
  return accountApi(filename,{secure,assistantOptions,trustProxy});
}
