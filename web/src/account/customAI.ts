import { hasTemporaryKey, removeAiKey, saveAiKey } from './aiKeys';
import { serverOrigin } from './replica';

export interface CustomAI {
  url: string;
  model: string;
}
interface Connection extends CustomAI {
  id: string;
  name: string;
  owner: string;
}
const sessions = new Map<string, Connection>();
const owner = (email: string) => JSON.stringify([serverOrigin(), email]);

export function completionUrl(input: string, exact=false) {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw Error('Nhập URL HTTPS đầy đủ của dịch vụ AI.');
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash ||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) ||
    !/^[/a-zA-Z0-9._~-]*$/.test(url.pathname) ||
    url.href.length > 500
  )
    throw Error('Dùng tên miền HTTPS công khai, không kèm khóa, tham số hoặc số cổng riêng.');
  if(exact)return url.href;
  const path = url.pathname.replace(/\/+$/, '') || '/v1';
  return url.origin + path + (path.endsWith('/chat/completions') ? '' : '/chat/completions');
}

export function importOpenApi(source: string) {
  const spec = JSON.parse(source);
  if (!/^3\./.test(spec?.openapi)) throw Error('Cần tệp OpenAPI 3 dạng JSON.');
  const path = Object.keys(spec.paths ?? {}).find(
    (p) => p.startsWith('/') && p.endsWith('/chat/completions') && spec.paths[p]?.post,
  );
  if (!path) throw Error('Không tìm thấy POST /chat/completions tương thích OpenAI.');
  const route = spec.paths[path],
    operation = route.post;
  const server = (operation.servers ?? route.servers ?? spec.servers)?.[0]?.url;
  if (typeof server !== 'string' || server.includes('{'))
    throw Error('Tệp chưa có địa chỉ máy chủ cụ thể. Hãy nhập URL thủ công.');
  const suggested =
    operation.requestBody?.content?.['application/json']?.schema?.properties?.model?.default;
  return {
    url: completionUrl(server.replace(/\/+$/, '') + path),
    model: typeof suggested === 'string' ? suggested : '',
  };
}

export function connectCustom(email: string, endpoint: string, model: string, key: string) {
  const url = completionUrl(endpoint);
  model = model.trim();
  if (!/^[a-zA-Z0-9_.:/@+-]{1,150}$/.test(model))
    throw Error('Kiểm tra mã mô hình. Không dùng khoảng trắng.');
  const account = owner(email);
  const existing = [...sessions.values()].find(
    (p) => p.owner === account && p.url === url && p.model === model,
  );
  const id = existing?.id ?? 'custom-' + crypto.randomUUID();
  sessions.set(id, { id, name: new URL(url).hostname, owner: account, url, model });
  try {
    saveAiKey(email, id, key, true);
  } catch (error) {
    if (!existing) sessions.delete(id);
    throw error;
  }
  return id;
}
export function customConnections(email: string) {
  return [...sessions.values()]
    .filter((p) => p.owner === owner(email) && hasTemporaryKey(email, p.id))
    .map(({ id, url, model, name }) => ({ id, url, model, name, configured: false, ownKey: true }));
}
export function disconnectCustom(email: string, id: string) {
  if (sessions.get(id)?.owner !== owner(email)) return;
  sessions.delete(id);
  removeAiKey(email, id);
}
