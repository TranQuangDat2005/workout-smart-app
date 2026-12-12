import { readItem, writeItems } from '../account/storage';
export interface PantryItem025 {
  readonly itemId: string;
  readonly foodId: string;
  readonly stockMg: string;
  readonly revision: number;
  readonly expiresOn?: string | null;
  readonly location?: string | null;
}

export interface AdjustPantry025 {
  readonly itemId?: string;
  readonly foodId: string;
  readonly deltaMg: string;
  readonly expectedRevision?: number;
  readonly operationId: string;
  readonly idempotencyKey: string;
  readonly payloadVersion: 1;
  readonly expiresOn?: string;
  readonly location?: string;
}

type TauriWindow = Window & { __TAURI__?: { core?: { invoke<T>(command: string, args?: unknown): Promise<T> } } };
const key = 'workoutsmart.web.feature025.pantry.v1';
const receiptKey = 'workoutsmart.web.feature025.pantry.receipts.v1';

function invoke<T>(command: string, args?: unknown): Promise<T> | undefined {
  return (window as TauriWindow).__TAURI__?.core?.invoke<T>(command, args);
}

function load<T>(storageKey: string, fallback: T, staged?: Record<string,string>): T {
  try { return JSON.parse(staged?.[storageKey] ?? readItem(storageKey) ?? '') as T; } catch { return fallback; }
}

export async function listPantry025(staged?: Record<string,string>): Promise<PantryItem025[]> {
  return invoke<PantryItem025[]>('f025_list_pantry') ?? load<PantryItem025[]>(key, [], staged);
}

export async function adjustPantry025(input: AdjustPantry025, staged?: Record<string,string>): Promise<PantryItem025> {
  if (!/^-?[1-9][0-9]*$/u.test(input.deltaMg)) throw new Error('Khối lượng thay đổi không hợp lệ');
  const native = invoke<PantryItem025>('f025_adjust_pantry', { input });
  if (native) return native;
  const receipts = load<Record<string, { payload: string; result: PantryItem025 }>>(receiptKey, {}, staged);
  const payload = JSON.stringify(input);
  const receipt = receipts[input.idempotencyKey];
  if (receipt) {
    if (receipt.payload !== payload) throw new Error('Idempotency key đã được dùng với payload khác');
    return receipt.result;
  }
  const items = load<PantryItem025[]>(key, [], staged);
  const index = items.findIndex((item) => item.foodId === input.foodId);
  const current = items[index];
  if ((current?.revision ?? undefined) !== input.expectedRevision) throw new Error('Tồn kho đã thay đổi');
  const balance = BigInt(current?.stockMg ?? '0') + BigInt(input.deltaMg);
  if (balance < 0n) throw new Error('Không đủ tồn kho');
  const result: PantryItem025 = {
    itemId: current?.itemId ?? input.itemId ?? crypto.randomUUID(),
    foodId: input.foodId,
    stockMg: balance.toString(),
    revision: (current?.revision ?? 0) + 1,
    expiresOn: input.expiresOn,
    location: input.location,
  };
  if (index >= 0) items[index] = result; else items.push(result);
  receipts[input.idempotencyKey] = { payload, result };
  const changes = {[key]:JSON.stringify(items),[receiptKey]:JSON.stringify(receipts)};
  if (staged) Object.assign(staged,changes);
  else await writeItems(changes);
  return result;
}
