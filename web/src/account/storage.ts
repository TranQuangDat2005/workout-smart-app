export interface WebAssistantProvider {
  id: string;
  name: string;
  model: string;
  configured: boolean;
}

export interface AccountState {
  email: string;
  version: number;
  documents: Record<string,string>;
  assistant?: { providers: WebAssistantProvider[] };
}
let current: AccountState | undefined;
let saving = false;

export async function request<T>(route: string, data?: unknown): Promise<T> {
  const response = await fetch('/api/account/' + route, {
    method: data === undefined ? 'GET' : 'POST',
    headers: data === undefined ? {} : {'Content-Type':'application/json','X-Workout-Request':'1'},
    body: data === undefined ? undefined : JSON.stringify(data),
    cache:'no-store',
  });
  const payload = await response.json();
  if (!response.ok) {
    if (current && response.status === 401) window.location.reload();
    throw Object.assign(new Error(payload.error), {status:response.status});
  }
  return payload as T;
}

export function attachAccount(state: AccountState) { current = state; }
export function getWebAssistant() { return current?.assistant; }
export function askWebAssistant(providerId: string, prompt: string) {
  if (!current?.assistant?.providers?.some(provider=>provider.id===providerId && provider.configured)) {
    throw new Error('Nhà cung cấp chưa được cấu hình. Hãy đổi chế độ.');
  }
  return request<{text:string}>('assistant',{email:current.email,providerId,prompt});
}
export function readItem(key: string) {
  return current ? current.documents[key] ?? null : localStorage.getItem(key);
}
export async function writeItems(changes: Record<string,string>) {
  const account = current;
  if (!account) {
    for (const [key,value] of Object.entries(changes)) localStorage.setItem(key,value);
    return;
  }
  if (saving) throw new Error('Đang lưu thay đổi khác. Vui lòng thử lại.');
  saving = true;
  try {
    const {version} = await request<{version:number}>('state',{email:account.email,version:account.version,changes});
    Object.assign(account.documents,changes);
    account.version = version;
  } finally { saving = false; }
}
