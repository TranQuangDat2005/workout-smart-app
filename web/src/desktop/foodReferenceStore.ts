import { readItem, writeItems } from '../account/storage';
import {
  validateFoodReferenceDraft,
  type FoodReferenceDraft,
} from '../domain/feature025/food';

export interface FoodReferenceRecord {
  readonly foodId: string;
  readonly revision: number;
  readonly archivedAt: string | null;
  readonly version: number;
  readonly name: string;
  readonly baseMg: string;
  readonly nutrition: {
    readonly proteinMg?: string; readonly carbMg?: string;
    readonly fatMg?: string; readonly energyMcal?: string;
  };
  readonly nutritionPer100g: {
    readonly proteinMg?: string; readonly carbMg?: string;
    readonly fatMg?: string; readonly energyMcal?: string;
  };
  readonly provenance: string;
  readonly verification: string;
  readonly kind: string;
  readonly allergenState: string;
  readonly allergens: readonly string[];
  readonly dietaryTags: readonly string[];
  readonly conversions: ReadonlyArray<{
    readonly unitCode: string; readonly mgPerUnit: string; readonly verification: string;
  }>;
}

export interface UpsertFoodReference {
  readonly foodId?: string;
  readonly expectedRevision?: number;
  readonly draft: FoodReferenceDraft;
}

type TauriWindow = Window & {
  __TAURI__?: { core?: { invoke<T>(command: string, args?: unknown): Promise<T> } };
};

const storageKey = 'workoutsmart.web.feature025.foods.v1';

function nativeInvoke<T>(command: string, args?: unknown): Promise<T> | undefined {
  return (window as TauriWindow).__TAURI__?.core?.invoke<T>(command, args);
}

function fallbackRecords(): FoodReferenceRecord[] {
  try {
    const parsed: unknown = JSON.parse(readItem(storageKey) ?? '[]');
    return Array.isArray(parsed) ? parsed as FoodReferenceRecord[] : [];
  } catch {
    return [];
  }
}

function saveFallback(records: FoodReferenceRecord[]) {
  return writeItems({[storageKey]: JSON.stringify(records)});
}

function normalizePer100(value: string | undefined, baseMg: string): string | undefined {
  if (value === undefined) return undefined;
  const denominator = BigInt(baseMg);
  const product = BigInt(value) * 100_000n;
  const quotient = product / denominator;
  const remainder = product % denominator;
  return (remainder * 2n >= denominator ? quotient + 1n : quotient).toString();
}

export async function listFoodReferences(
  query = '',
  includeArchived = false,
): Promise<FoodReferenceRecord[]> {
  const native = nativeInvoke<FoodReferenceRecord[]>('f025_list_foods', { query, includeArchived });
  if (native) return native;
  const normalized = query.trim().toLocaleLowerCase();
  return fallbackRecords()
    .filter((record) => includeArchived || record.archivedAt === null)
    .filter((record) => !normalized || record.name.toLocaleLowerCase().includes(normalized))
    .sort((left, right) => left.name.localeCompare(right.name, 'vi'));
}

export async function upsertFoodReference(input: UpsertFoodReference): Promise<FoodReferenceRecord> {
  const checked = validateFoodReferenceDraft(input.draft);
  if (!checked.ok) throw new Error(checked.error.code === 'needs_input'
    ? `Cần bổ sung ${checked.error.field}`
    : `${checked.error.field} không hợp lệ`);
  const nativeDraft = {
    name: checked.value.name,
    baseMg: checked.value.base_mg,
    nutrition: {
      proteinMg: checked.value.nutrition.protein_mg,
      carbMg: checked.value.nutrition.carb_mg,
      fatMg: checked.value.nutrition.fat_mg,
      energyMcal: checked.value.nutrition.energy_mcal,
    },
    provenance: checked.value.provenance,
    verification: checked.value.verification,
    kind: checked.value.kind,
    allergenState: checked.value.allergen_state,
    allergens: checked.value.allergens,
    dietaryTags: checked.value.dietary_tags,
    conversions: checked.value.conversions.map((conversion) => ({
      unitCode: conversion.unit_code,
      mgPerUnit: conversion.mg_per_unit,
      verification: conversion.verification,
    })),
  };
  const native = nativeInvoke<FoodReferenceRecord>('f025_upsert_food', {
    input: { foodId: input.foodId, expectedRevision: input.expectedRevision, draft: nativeDraft },
  });
  if (native) return native;
  const records = fallbackRecords();
  const foodId = input.foodId ?? crypto.randomUUID();
  const index = records.findIndex((record) => record.foodId === foodId);
  const current = index >= 0 ? records[index] : undefined;
  if ((current?.revision ?? undefined) !== input.expectedRevision) {
    throw new Error('FoodReference đã thay đổi; hãy tải lại');
  }
  if (current?.archivedAt) throw new Error('Thực phẩm đã ngừng sử dụng');
  const next: FoodReferenceRecord = {
    foodId,
    version: (current?.version ?? 0) + 1,
    revision: (current?.revision ?? 0) + 1,
    archivedAt: null,
    name: checked.value.name,
    baseMg: checked.value.base_mg,
    nutrition: {
      proteinMg: checked.value.nutrition.protein_mg,
      carbMg: checked.value.nutrition.carb_mg,
      fatMg: checked.value.nutrition.fat_mg,
      energyMcal: checked.value.nutrition.energy_mcal,
    },
    nutritionPer100g: {
      proteinMg: normalizePer100(checked.value.nutrition.protein_mg, checked.value.base_mg),
      carbMg: normalizePer100(checked.value.nutrition.carb_mg, checked.value.base_mg),
      fatMg: normalizePer100(checked.value.nutrition.fat_mg, checked.value.base_mg),
      energyMcal: normalizePer100(checked.value.nutrition.energy_mcal, checked.value.base_mg),
    },
    provenance: checked.value.provenance,
    verification: checked.value.verification,
    kind: checked.value.kind,
    allergenState: checked.value.allergen_state,
    allergens: checked.value.allergens ?? [],
    dietaryTags: checked.value.dietary_tags ?? [],
    conversions: checked.value.conversions.map((conversion) => ({
      unitCode: conversion.unit_code,
      mgPerUnit: conversion.mg_per_unit,
      verification: conversion.verification,
    })),
  };
  if (index >= 0) records[index] = next; else records.push(next);
  await saveFallback(records);
  return next;
}

export async function archiveFoodReference(foodId: string, expectedRevision: number): Promise<FoodReferenceRecord> {
  const native = nativeInvoke<FoodReferenceRecord>('f025_archive_food', {
    input: { foodId, expectedRevision },
  });
  if (native) return native;
  const records = fallbackRecords();
  const index = records.findIndex((record) => record.foodId === foodId);
  const current = records[index];
  if (!current || current.revision !== expectedRevision || current.archivedAt) {
    throw new Error('FoodReference không tồn tại hoặc đã thay đổi');
  }
  const next = { ...current, revision: current.revision + 1, archivedAt: new Date().toISOString() };
  records[index] = next;
  await saveFallback(records);
  return next;
}
