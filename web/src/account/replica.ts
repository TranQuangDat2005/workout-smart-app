import type { AccountState } from './storage';

type Documents = Record<string, string>;
export interface Replica {
  origin: string;
  account: AccountState;
  base: Documents;
}
export type Choice = 'device' | 'server';
export function diff(before: Documents, after: Documents): Documents {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => value !== before[key]));
}
export function reconcile(local: Replica, remote: AccountState, choice?: Choice) {
  if (local.account.email !== remote.email) throw Error('Tài khoản trên máy chủ đã thay đổi.');
  if (remote.version < local.account.version)
    throw Error('Máy chủ đã khôi phục phiên bản cũ. Giữ nguyên dữ liệu trên máy.');
  const changes: Documents = {};
  const conflicts: string[] = [];
  for (const [key, value] of Object.entries(diff(local.base, local.account.documents))) {
    if (remote.documents[key] === value) continue;
    if (remote.documents[key] !== local.base[key]) {
      conflicts.push(key);
      if (choice !== 'device') continue;
    }
    changes[key] = value;
  }
  return { changes, conflicts };
}

type Invoke = <T>(name: string, args?: Record<string, unknown>) => Promise<T>;
const host = window as Window & { __TAURI_INTERNALS__?: { invoke: Invoke }; __TAURI__?: unknown };
export const bridge = host.__TAURI__ ? undefined : host.__TAURI_INTERNALS__;
let origin = '';
export async function connectService() {
  if (!bridge) return;
  origin = await bridge.invoke<string>('service_origin');
}
export function serverOrigin() {
  return origin;
}
export async function nativeRequest<T>(route: string, body?: unknown) {
  const reply = await bridge!.invoke<{ status: number; data: T & { error?: string } }>(
    'account_request',
    { route, body: body ?? null },
  );
  if (reply.status < 200 || reply.status >= 300)
    throw Object.assign(Error(reply.data.error ?? 'Máy chủ từ chối yêu cầu.'), {
      status: reply.status,
    });
  return reply.data;
}

type Remote = {
  get: () => Promise<AccountState>;
  put: (email: string, version: number, changes: Documents) => Promise<number>;
};
export async function synchronize(
  local: Replica,
  api: Remote,
  decision?: { version: number; choice: Choice },
) {
  const remote = await api.get();
  if (
    !Number.isSafeInteger(remote.version) ||
    !remote.email ||
    !remote.documents ||
    Array.isArray(remote.documents) ||
    typeof remote.documents !== 'object' ||
    Object.values(remote.documents).some((item) => typeof item !== 'string')
  ) {
    throw Error('Máy chủ không trả về hồ sơ hợp lệ.');
  }
  const choice = decision?.version === remote.version ? decision.choice : undefined;
  const { changes, conflicts } = reconcile(local, remote, choice);
  if (conflicts.length && !choice)
    return { kind: 'conflict' as const, version: remote.version, conflicts };
  const version = Object.keys(changes).length
    ? await api.put(remote.email, remote.version, changes)
    : remote.version;
  const documents = { ...remote.documents, ...changes };
  if (!Number.isSafeInteger(version) || version < remote.version)
    throw Error('Phiên bản lưu không hợp lệ.');
  const value: Replica = {
    origin: local.origin,
    account: { ...remote, version, documents },
    base: { ...documents },
  };
  return {
    kind: 'ok' as const,
    value,
    refresh: Object.keys(diff(local.account.documents, documents)).length > 0,
  };
}
