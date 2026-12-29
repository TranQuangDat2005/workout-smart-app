import { bridge, serverOrigin } from './replica';
const PREFIX = 'workoutsmart.web.ai-key.v1:';
const sessionKeys = new Map<string, string>();
const listeners = new Set<() => void>();
let version = 0;

const slot = (email: string, providerId: string) =>
  `${bridge ? serverOrigin() + '/' : ''}${PREFIX}${email}:${providerId}`;

export function validAiKey(key: string): boolean {
  // Printable ASCII without spaces, so the key can never break an HTTP header.
  return /^[\x21-\x7e]{8,512}$/.test(key);
}

// Keys the user entered on this browser (Feature 039). They stay here, scoped to
// the account, and reach the server one request at a time; the server never keeps them.

export function hasTemporaryKey(email: string, providerId: string): boolean {
  return sessionKeys.has(slot(email, providerId));
}

export function readAiKey(email: string, providerId: string): string {
  try {
    if (bridge || sessionKeys.has(slot(email, providerId)))
      return sessionKeys.get(slot(email, providerId)) ?? '';
    return localStorage.getItem(slot(email, providerId)) ?? '';
  } catch {
    return '';
  }
}

export function saveAiKey(email: string, providerId: string, key: string, temporary = false): void {
  if (!validAiKey(key))
    throw new Error('Khóa API phải có 8 đến 512 ký tự và không chứa khoảng trắng.');
  try {
    if (bridge || temporary) sessionKeys.set(slot(email, providerId), key);
    else {
      localStorage.setItem(slot(email, providerId), key);
      sessionKeys.delete(slot(email, providerId));
    }
  } catch {
    throw new Error('Trình duyệt không cho lưu khóa. Hãy kiểm tra cài đặt quyền riêng tư.');
  }
  version += 1;
  listeners.forEach((notify) => {
    notify();
  });
}

export function removeAiKey(email: string, providerId: string): void {
  try {
    sessionKeys.delete(slot(email, providerId));
    if (!bridge) localStorage.removeItem(slot(email, providerId));
  } catch {
    /* Nothing readable is stored for this browser. */
  }
  version += 1;
  listeners.forEach((notify) => {
    notify();
  });
}

export function subscribeAiKeys(notify: () => void): () => void {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function aiKeyVersion(): number {
  return version;
}
