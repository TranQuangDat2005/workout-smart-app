import { accountApi } from './accounts.mjs';

export function openAccounts(secure, assistantOptions, trustProxy = false) {
  if (secure && !trustProxy) console.warn('WORKOUTSMART_TRUST_PROXY chưa bật: sau reverse proxy mọi người dùng chung một giới hạn đăng nhập. Xem docs/web-multi-user.md.');
  return accountApi(process.env.DATABASE_URL,{secure,assistantOptions,trustProxy});
}
