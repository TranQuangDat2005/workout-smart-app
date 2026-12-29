import { accountApi } from './accounts.mjs';

export function openAccounts(secure, assistantOptions, trustProxy = false) {
  if (secure && !trustProxy) console.warn('WORKOUTSMART_TRUST_PROXY chưa bật: sau reverse proxy mọi người dùng chung một giới hạn đăng nhập. Xem docs/web-multi-user.md.');
  return accountApi(process.env.DATABASE_URL,{secure,saas:process.env.WORKOUTSMART_SAAS==='1',assistantOptions:{...assistantOptions,masterKey:process.env.WORKOUTSMART_AI_MASTER_KEY},trustProxy});
}
