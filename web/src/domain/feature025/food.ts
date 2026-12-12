/** Nonnegative i64 encoded as a canonical decimal string at the IPC boundary. */
export type FoodFixedPoint = string;
export type FoodVerification = 'verified' | 'unverified' | 'needs_input';
export type FoodAllergenState = 'verified' | 'unknown' | 'needs_input';
export type FoodKind = 'single' | 'composite';
export type FoodDietaryTag = 'vegetarian' | 'vegan';

export interface FoodNutrition {
  readonly protein_mg: FoodFixedPoint;
  readonly carb_mg: FoodFixedPoint;
  readonly fat_mg: FoodFixedPoint;
  readonly energy_mcal: FoodFixedPoint;
}

export type FoodNutritionDraft = Partial<FoodNutrition>;

export interface FoodConversionDraft {
  readonly unit_code: string;
  readonly mg_per_unit: FoodFixedPoint;
  readonly verification: FoodVerification;
}

export interface FoodReferenceDraft {
  readonly name: string;
  readonly base_mg: FoodFixedPoint;
  readonly nutrition: FoodNutritionDraft;
  readonly provenance: string;
  readonly verification: FoodVerification;
  readonly kind: FoodKind;
  readonly allergen_state: FoodAllergenState;
  readonly allergens?: readonly string[];
  readonly dietary_tags?: readonly FoodDietaryTag[];
  readonly conversions: readonly FoodConversionDraft[];
}

export interface FoodReferenceIdentity {
  readonly food_id: string;
  readonly revision: number;
  readonly archived_at: string | null;
}

/** Version content stays immutable when the identity is archived or edited. */
export interface FoodReferenceVersion extends FoodReferenceDraft {
  readonly food_id: string;
  readonly version: number;
  readonly nutrition_per_100g: FoodNutritionDraft;
}

export type FoodPortionDraft =
  | { readonly kind: 'mg'; readonly mg: FoodFixedPoint }
  | { readonly kind: 'unit'; readonly unit_code: string; readonly milli_units: FoodFixedPoint };

/** Snapshot returned by Rust, including the version and original measurement. */
export interface FoodPortionSnapshot {
  readonly food_id: string;
  readonly food_version: number;
  readonly food_name: string;
  readonly portion: FoodPortionDraft;
  readonly actual_mg: FoodFixedPoint;
  readonly nutrition: FoodNutrition;
}

export type FoodValidationError =
  | { readonly code: 'validation_error'; readonly field: string }
  | { readonly code: 'needs_input'; readonly field: string };

export type FoodValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: FoodValidationError };

const I64_MAX = 9223372036854775807n;
const nutritionKeys = ['protein_mg', 'carb_mg', 'fat_mg', 'energy_mcal'] as const;
const referenceKeys = [
  'name', 'base_mg', 'nutrition', 'provenance', 'verification', 'kind',
  'allergen_state', 'allergens', 'dietary_tags', 'conversions',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function nonblank(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function fixedPoint(value: unknown): bigint | undefined {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,18})$/u.test(value)) return undefined;
  const integer = BigInt(value);
  return integer <= I64_MAX ? integer : undefined;
}

function positiveFixedPoint(value: unknown): boolean {
  const integer = fixedPoint(value);
  return integer !== undefined && integer > 0n;
}

function isVerification(value: unknown): value is FoodVerification {
  return value === 'verified' || value === 'unverified' || value === 'needs_input';
}

function isListOf(value: unknown, check: (item: unknown) => boolean): boolean {
  if (!Array.isArray(value)) return false;
  for (const item of value) {
    if (!check(item)) return false;
  }
  return true;
}

function invalid(field: string): FoodValidationResult<never> {
  return { ok: false, error: { code: 'validation_error', field } };
}

function needsInput(field: string): FoodValidationResult<never> {
  return { ok: false, error: { code: 'needs_input', field } };
}

/** Preflight the raw draft. Rust owns normalization, rounding and meal policy. */
export function validateFoodReferenceDraft(input: unknown): FoodValidationResult<FoodReferenceDraft> {
  if (!isRecord(input) || !hasOnlyKeys(input, referenceKeys)) return invalid('reference');
  if (!nonblank(input.name)) return invalid('name');
  if (!nonblank(input.provenance)) return invalid('provenance');
  if (!isVerification(input.verification)) return invalid('verification');
  if (input.kind !== 'single' && input.kind !== 'composite') return invalid('kind');
  if (input.allergen_state !== 'verified' && input.allergen_state !== 'unknown' &&
      input.allergen_state !== 'needs_input') return invalid('allergen_state');

  const base = fixedPoint(input.base_mg);
  if (base === undefined || base === 0n) return invalid('base_mg');
  if (!isRecord(input.nutrition) || !hasOnlyKeys(input.nutrition, nutritionKeys)) {
    return invalid('nutrition');
  }
  for (const key of nutritionKeys) {
    const value = input.nutrition[key];
    if (value === undefined) {
      if (input.verification === 'verified') return needsInput(`nutrition.${key}`);
      continue;
    }
    const amount = fixedPoint(value);
    if (amount === undefined || (key !== 'energy_mcal' && amount > base)) {
      return invalid(`nutrition.${key}`);
    }
  }

  if (input.allergens !== undefined && !isListOf(input.allergens, nonblank)) {
    return invalid('allergens');
  }
  if (input.dietary_tags !== undefined && !isListOf(input.dietary_tags,
    (tag) => tag === 'vegetarian' || tag === 'vegan')) return invalid('dietary_tags');
  if (input.verification === 'verified' && input.allergen_state !== 'verified') {
    return needsInput('allergen_state');
  }
  if (input.allergen_state === 'verified' && input.allergens === undefined) {
    return needsInput('allergens');
  }

  if (!Array.isArray(input.conversions)) return invalid('conversions');
  const units = new Set<string>();
  for (const [index, conversion] of input.conversions.entries()) {
    const field = `conversions.${index}`;
    if (!isRecord(conversion) || !hasOnlyKeys(conversion, ['unit_code', 'mg_per_unit', 'verification'])) {
      return invalid(field);
    }
    if (!nonblank(conversion.unit_code) || units.has(conversion.unit_code)) {
      return invalid(`${field}.unit_code`);
    }
    if (!positiveFixedPoint(conversion.mg_per_unit)) return invalid(`${field}.mg_per_unit`);
    if (!isVerification(conversion.verification)) return invalid(`${field}.verification`);
    units.add(conversion.unit_code);
  }

  return { ok: true, value: input as unknown as FoodReferenceDraft };
}

/** Preflight a portion and, when supplied, the selected reference version. */
export function validateFoodPortionDraft(
  input: unknown,
  reference?: Pick<FoodReferenceDraft, 'verification' | 'conversions'>,
): FoodValidationResult<FoodPortionDraft> {
  if (!isRecord(input)) return invalid('portion');
  let portion: FoodPortionDraft;
  if (input.kind === 'mg' && hasOnlyKeys(input, ['kind', 'mg'])) {
    if (typeof input.mg !== 'string' || !positiveFixedPoint(input.mg)) return invalid('mg');
    portion = { kind: 'mg', mg: input.mg };
  } else if (input.kind === 'unit' && hasOnlyKeys(input, ['kind', 'unit_code', 'milli_units'])) {
    if (!nonblank(input.unit_code)) return invalid('unit_code');
    if (typeof input.milli_units !== 'string' || !positiveFixedPoint(input.milli_units)) {
      return invalid('milli_units');
    }
    portion = { kind: 'unit', unit_code: input.unit_code, milli_units: input.milli_units };
  } else {
    return invalid('portion');
  }
  if (reference && reference.verification !== 'verified') return needsInput('nutrition');
  if (reference && portion.kind === 'unit' && !reference.conversions.some(
    (conversion) => conversion.unit_code === portion.unit_code && conversion.verification === 'verified',
  )) return needsInput('conversion');
  return { ok: true, value: portion };
}
