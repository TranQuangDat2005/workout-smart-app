import {
  validateFoodPortionDraft,
  validateFoodReferenceDraft,
  type FoodReferenceDraft,
} from './food';

const verifiedFood = (): FoodReferenceDraft => ({
  name: 'Ức gà chín',
  base_mg: '100000',
  nutrition: {
    protein_mg: '31000',
    carb_mg: '0',
    fat_mg: '3600',
    energy_mcal: '165000',
  },
  provenance: 'user_confirmed_label',
  verification: 'verified',
  kind: 'single',
  allergen_state: 'verified',
  allergens: [],
  dietary_tags: [],
  conversions: [{ unit_code: 'serving', mg_per_unit: '150000', verification: 'verified' }],
});

test('accepts a complete verified food reference without converting fixed-point strings', () => {
  const draft = verifiedFood();

  expect(validateFoodReferenceDraft(draft)).toEqual({ ok: true, value: draft });
});

test('requires canonical nutrition and allergen metadata before verification', () => {
  expect(validateFoodReferenceDraft({
    ...verifiedFood(),
    nutrition: { protein_mg: '31000' },
  })).toEqual({
    ok: false,
    error: { code: 'needs_input', field: 'nutrition.carb_mg' },
  });

  expect(validateFoodReferenceDraft({
    ...verifiedFood(),
    allergen_state: 'unknown',
  })).toEqual({
    ok: false,
    error: { code: 'needs_input', field: 'allergen_state' },
  });
});

test('rejects unsafe fixed-point values and duplicate conversions', () => {
  expect(validateFoodReferenceDraft({
    ...verifiedFood(),
    base_mg: '9223372036854775808',
  })).toEqual({
    ok: false,
    error: { code: 'validation_error', field: 'base_mg' },
  });

  const conversion = verifiedFood().conversions[0];
  expect(validateFoodReferenceDraft({
    ...verifiedFood(),
    conversions: [conversion, conversion],
  })).toEqual({
    ok: false,
    error: { code: 'validation_error', field: 'conversions.1.unit_code' },
  });
});

test('accepts positive mass and requires the selected food-specific verified conversion', () => {
  expect(validateFoodPortionDraft({ kind: 'mg', mg: '200000' }, verifiedFood())).toEqual({
    ok: true,
    value: { kind: 'mg', mg: '200000' },
  });

  expect(validateFoodPortionDraft(
    { kind: 'unit', unit_code: 'cup', milli_units: '500' },
    verifiedFood(),
  )).toEqual({
    ok: false,
    error: { code: 'needs_input', field: 'conversion' },
  });
});

test('does not allow an unverified reference to create a portion snapshot request', () => {
  expect(validateFoodPortionDraft(
    { kind: 'mg', mg: '100000' },
    { ...verifiedFood(), verification: 'unverified' },
  )).toEqual({
    ok: false,
    error: { code: 'needs_input', field: 'nutrition' },
  });
});
