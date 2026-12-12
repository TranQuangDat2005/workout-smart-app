import { listFoodReferences, upsertFoodReference } from './foodReferenceStore';

beforeEach(() => localStorage.clear());

test('browser fallback normalizes an arbitrary label amount to 100 g with fixed-point rounding', async () => {
  const record = await upsertFoodReference({
    draft: {
      name: 'Sữa 250 g',
      base_mg: '250000',
      nutrition: { protein_mg: '8000', carb_mg: '12000', fat_mg: '9000', energy_mcal: '160000' },
      provenance: 'user_imported_spreadsheet',
      verification: 'verified',
      kind: 'single',
      allergen_state: 'verified',
      allergens: [],
      dietary_tags: [],
      conversions: [],
    },
  });

  expect(record.nutrition).toEqual({ proteinMg: '8000', carbMg: '12000', fatMg: '9000', energyMcal: '160000' });
  expect(record.nutritionPer100g).toEqual({ proteinMg: '3200', carbMg: '4800', fatMg: '3600', energyMcal: '64000' });
  expect((await listFoodReferences())[0]?.nutritionPer100g.energyMcal).toBe('64000');
});
