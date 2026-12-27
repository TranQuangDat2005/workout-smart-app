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
let previous: string | null = null;
let origin = '';
export function selectOrigin(value: string) {
  if (bridge) {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    )
      throw Error('Nhập địa chỉ HTTPS của máy chủ, ví dụ https://fit.example.com');
    origin = url.origin;
  } else origin = location.origin;
  return origin;
}
export function serverOrigin() {
  return origin;
}
export async function nativeRequest<T>(route: string, body?: unknown) {
  const reply = await bridge!.invoke<{ status: number; data: T & { error?: string } }>(
    'account_request',
    { origin, route, body: body ?? null },
  );
  if (reply.status < 200 || reply.status >= 300)
    throw Object.assign(Error(reply.data.error ?? 'Máy chủ từ chối yêu cầu.'), {
      status: reply.status,
    });
  return reply.data;
}

// Each write checks the snapshot read by this window, including across browser tabs.
async function browserStore(next?: string | null): Promise<string | null> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('workoutsmart-offline', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('snapshot');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('snapshot', next === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('snapshot');
      const read = store.get('current');
      tx.oncomplete = () => resolve(read.result ?? null);
      tx.onabort = () => reject(tx.error ?? Error('Dữ liệu đã đổi ở tab khác. Hãy tải lại.'));
      read.onsuccess = () => {
        if (next === undefined) return;
        if ((read.result ?? null) !== previous) {
          tx.abort();
          return;
        }
        if (next === null) store.delete('current');
        else store.put(next, 'current');
      };
    });
  } finally {
    db.close();
  }
}
export async function restore(): Promise<Replica | null> {
  previous = bridge ? await bridge.invoke<string | null>('load_snapshot') : await browserStore();
  if (!previous) return null;
  const value: Replica = JSON.parse(previous);
  if (value.origin) selectOrigin(value.origin);
  return value;
}
export async function persist(value: Replica | null) {
  const body = value ? JSON.stringify(value) : null;
  if (bridge) await bridge.invoke('save_snapshot', { body, previous });
  else await browserStore(body);
  previous = body;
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
