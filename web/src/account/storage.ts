import { customConnections } from './customAI';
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
  admin?: boolean;
  assistant?: {
    providers: WebAssistantProvider[];
    managed?: boolean;
    brand?: string;
    used?: number;
    limit?: number;
    monthly?: number | null;
    usedMonth?: number;
  };
}
let current: AccountState | undefined;
let saving = false;

export async function request<T>(route: string, data?: unknown): Promise<T> {
  if (bridge) {
    try {
      return await nativeRequest<T>(route, data);
    } catch (err) {
      if (current && (err as { status?: number })?.status === 401) location.reload();
      throw typeof err === 'string' ? new Error(err) : err;
    }
  }
  const response = await fetch('/api/account/' + route, {
    method: data === undefined ? 'GET' : 'POST',
    headers:
      data === undefined ? {} : { 'Content-Type': 'application/json', 'X-Workout-Request': '1' },
    body: data === undefined ? undefined : JSON.stringify(data),
    cache: 'no-store',
  });
  const payload = await response.json();
  if (!response.ok) {
    if (current && response.status === 401) window.location.reload();
    throw Object.assign(new Error(payload.error), { status: response.status });
  }
  return payload as T;
}

export function attachAccount(state: AccountState | undefined) {
  current = state;
}
export function managedAI() {
  return current?.assistant?.managed ? current.assistant : undefined;
}
export async function updateManagedStatus() {
  const service = managedAI();
  if (!service) return;
  const next = await request<NonNullable<AccountState['assistant']>>('ai-status');
  if (service === managedAI()) Object.assign(service, next);
}
export function getWebAssistant() {
  if (managedAI()) return current?.assistant;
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
  const service = managedAI();
  if (service) return service.providers.map((p) => ({ ...p, ownKey: false }));
  const email = getAccountEmail();
  return [
    ...(getWebAssistant()?.providers ?? [])
      .map((provider) => ({ ...provider, ownKey: readAiKey(email, provider.id).length > 0 }))
      .filter((provider) => provider.configured || provider.ownKey),
    ...customConnections(email),
  ];
}
export async function askWebAssistant(providerId: string, prompt: string) {
  const provider = current && getWebAssistantProviders().find((item) => item.id === providerId);
  if (!current || !provider) {
    throw new Error(
      'Nhà cung cấp chưa được cấu hình. Hãy nhập khóa trong Cài đặt hoặc đổi chế độ.',
    );
  }
  const service = managedAI();
  if (service) {
    const result = await request<{ text: string; used: number; limit: number }>('assistant', {
      email: current.email,
      providerId,
      prompt,
    });
    service.used = result.used;
    if (service.usedMonth != null) service.usedMonth++;
    service.limit = result.limit;
    return result;
  }
  const custom = customConnections(current.email).find((p) => p.id === providerId);
  if (custom) {
    const { url, model } = custom;
    const key = readAiKey(current.email, providerId);
    if (bridge) return askDirect('custom', key, prompt, { url, model });
    return request<{ text: string }>('assistant', {
      email: current.email,
      providerId: 'custom',
      prompt,
      apiKey: key,
      custom: { url, model },
    });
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
