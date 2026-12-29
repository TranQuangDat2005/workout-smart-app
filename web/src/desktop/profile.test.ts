import { getProfile, normalizeProfile, ProfileInput, saveProfile } from './profile';
const base: ProfileInput = {
  displayName: '  Đạt  ',
  age: 30,
  sex: 'male',
  activityLevel: 'moderate',
  weightKg: 70,
  heightCm: 170,
  goalType: 'maintain',
  timezone: 'Asia/Ho_Chi_Minh',
};
beforeEach(() => localStorage.clear());
test('normalizes a valid profile', () => expect(normalizeProfile(base).displayName).toBe('Đạt'));
test.each([{ age: 9 }, { age: 121 }, { heightCm: 99 }, { weightKg: 501 }])(
  'rejects invalid boundaries',
  (patch) => expect(() => normalizeProfile({ ...base, ...patch })).toThrow(),
);
test('persists and reloads profile in web mode', async () => {
  await saveProfile(base);
  await expect(getProfile()).resolves.toMatchObject({ displayName: 'Đạt', goalType: 'maintain' });
});
test('invalid profile does not persist in web mode', async () => {
  await expect(saveProfile({ ...base, age: 9 })).rejects.toThrow('Tuổi');
  await expect(getProfile()).resolves.toBeNull();
});
test('keeps a user-defined calorie adjustment without fixed presets', () => {
  expect(
    normalizeProfile({ ...base, calorieStrategy: 'custom', customCalorieAdjustment: -275 })
      .customCalorieAdjustment,
  ).toBe(-275);
});
test('clears custom adjustment when personalized suggestions are selected', () => {
  expect(
    normalizeProfile({ ...base, calorieStrategy: 'suggested', customCalorieAdjustment: -500 })
      .customCalorieAdjustment,
  ).toBeUndefined();
});

test.each([
  'displayName',
  'age',
  'sex',
  'heightCm',
  'weightKg',
  'goalType',
  'activityLevel',
  'timezone',
])('requires %s on all profile writes', async (key) => {
  for (const value of [null, undefined, '', ' ', false, {}, []]) {
    await expect(saveProfile({ ...base, [key]: value })).rejects.toThrow();
  }
  expect(localStorage.length).toBe(0);
});
test.each([
  { age: 22.5 },
  { age: '32' },
  { heightCm: Infinity },
  { weightKg: NaN },
  { weightKg: 63.001 },
  { weightKg: '60' },
  { sex: 'other' },
  { activityLevel: 'invalid' },
  { goalType: 'other' },
  { calorieStrategy: 'unknown' },
  { calorieStrategy: 'custom', customCalorieAdjustment: null },
])('rejects invalid types, precision and choices', (patch) => {
  expect(() => normalizeProfile({ ...base, ...patch } as ProfileInput)).toThrow();
});
test('accepts exact bounds and one decimal place', () => {
  for (const patch of [
    { age: 10, weightKg: 20, heightCm: 100 },
    { age: 120, weightKg: 500, heightCm: 250 },
    { weightKg: 72.5, heightCm: 178.3 },
  ]) {
    expect(normalizeProfile({ ...base, ...patch })).toMatchObject(patch);
  }
});
