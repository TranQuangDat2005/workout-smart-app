import { directProviders, askDirect } from './directAI';
import { bridge, nativeRequest } from './replica';
import { readAiKey } from './aiKeys';
export interface WebAssistantProvider {
  id: string;
  name: string;
  model: string;
  configured: boolean;
}

export interface AccountState {
  email: string;
  version: number;
  documents: Record<string, string>;
  assistant?: { providers: WebAssistantProvider[] };
}
let current: AccountState | undefined;
let saving = false;
let storeLocal: ((changes: Record<string, string>) => Promise<void>) | undefined;

export async function request<T>(route: string, data?: unknown): Promise<T> {
  if (bridge) return nativeRequest<T>(route, data);
  const response = await fetch('/api/account/' + route, {
    method: data === undefined ? 'GET' : 'POST',
    headers:
      data === undefined ? {} : { 'Content-Type': 'application/json', 'X-Workout-Request': '1' },
    body: data === undefined ? undefined : JSON.stringify(data),
    cache: 'no-store',
  });
  const payload = await response.json();
  if (!response.ok) {
    if (current && !storeLocal && response.status === 401) window.location.reload();
    throw Object.assign(new Error(payload.error), { status: response.status });
  }
  return payload as T;
}

export function attachAccount(state: AccountState | undefined, save?: typeof storeLocal) {
  current = state;
  storeLocal = save;
}
export function getWebAssistant() {
  return bridge
    ? {
        providers: directProviders.map((p) => ({
          ...p,
          configured:
            current?.assistant?.providers.some((item) => item.id === p.id && item.configured) ??
            false,
        })),
      }
    : current?.assistant;
}
export function getAccountEmail() {
  return current?.email ?? '';
}
// A provider is usable when the server holds a key or this browser holds the user's own.
export function getWebAssistantProviders(): Array<WebAssistantProvider & { ownKey: boolean }> {
  const email = getAccountEmail();
  return (getWebAssistant()?.providers ?? [])
    .map((provider) => ({ ...provider, ownKey: readAiKey(email, provider.id).length > 0 }))
    .filter((provider) => provider.configured || provider.ownKey);
}
export async function askWebAssistant(providerId: string, prompt: string) {
  const provider = current && getWebAssistantProviders().find((item) => item.id === providerId);
  if (!current || !provider) {
    throw new Error(
      'Nhà cung cấp chưa được cấu hình. Hãy nhập khóa trong Cài đặt hoặc đổi chế độ.',
    );
  }
  if (bridge && provider.ownKey)
    return askDirect(providerId, readAiKey(current.email, providerId), prompt);
  return request<{ text: string }>('assistant', {
    email: current.email,
    providerId,
    prompt,
    apiKey: readAiKey(current.email, providerId) || undefined,
  });
}
export function readItem(key: string) {
  return current ? (current.documents[key] ?? null) : localStorage.getItem(key);
}
export async function writeItems(changes: Record<string, string>) {
  if (storeLocal) return storeLocal(changes);
  const account = current;
  if (!account) {
    for (const [key, value] of Object.entries(changes)) localStorage.setItem(key, value);
    return;
  }
  if (saving) throw new Error('Đang lưu thay đổi khác. Vui lòng thử lại.');
  saving = true;
  try {
    const { version } = await request<{ version: number }>('state', {
      email: account.email,
      version: account.version,
      changes,
    });
    Object.assign(account.documents, changes);
    account.version = version;
  } finally {
    saving = false;
  }
}
