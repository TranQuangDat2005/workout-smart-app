import { getProfile, normalizeProfile, ProfileInput, saveProfile } from './profile';
const base: ProfileInput = { displayName: '  Đạt  ', goalType: 'maintain', timezone: 'Asia/Ho_Chi_Minh' };
beforeEach(() => localStorage.clear());
test('normalizes a valid profile', () => expect(normalizeProfile(base).displayName).toBe('Đạt'));
test.each([{age:9},{age:121},{heightCm:99},{weightKg:501}])('rejects invalid boundaries', patch => expect(() => normalizeProfile({...base,...patch})).toThrow());
test('persists and reloads profile in web mode', async () => {
  await saveProfile(base);
  await expect(getProfile()).resolves.toMatchObject({ displayName: 'Đạt', goalType: 'maintain' });
});
test('invalid profile does not persist in web mode', async () => {
  await expect(saveProfile({ ...base, age: 9 })).rejects.toThrow('Tuổi');
  await expect(getProfile()).resolves.toBeNull();
});
test('keeps a user-defined calorie adjustment without fixed presets', () => {
  expect(normalizeProfile({ ...base, calorieStrategy: 'custom', customCalorieAdjustment: -275 }).customCalorieAdjustment).toBe(-275);
});
test('clears custom adjustment when personalized suggestions are selected', () => {
  expect(normalizeProfile({ ...base, calorieStrategy: 'suggested', customCalorieAdjustment: -500 }).customCalorieAdjustment).toBeUndefined();
});
