// Shared between the browser and the Node account API. Keep this module transport-independent.
export type ProfileErrors = Partial<
  Record<
    | 'displayName'
    | 'goalType'
    | 'age'
    | 'sex'
    | 'heightCm'
    | 'weightKg'
    | 'activityLevel'
    | 'calorieStrategy'
    | 'customCalorieAdjustment'
    | 'timezone',
    string
  >
>;
export function profileErrors(value: unknown): ProfileErrors {
  const p =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const errors: ProfileErrors = {};
  if (
    typeof p.displayName !== 'string' ||
    !p.displayName.trim() ||
    [...p.displayName.trim()].length > 80
  )
    errors.displayName = 'Nhập tên từ 1 đến 80 ký tự.';
  if (!['maintain', 'weight_loss', 'muscle_gain', 'endurance'].includes(p.goalType as string))
    errors.goalType = 'Chọn mục tiêu chính.';
  if (typeof p.age !== 'number' || !Number.isInteger(p.age) || p.age < 10 || p.age > 120)
    errors.age = 'Tuổi phải là số nguyên từ 10 đến 120.';
  if (p.sex !== 'male' && p.sex !== 'female') errors.sex = 'Chọn giới tính sinh học.';
  const measure = (n: unknown, min: number, max: number) =>
    typeof n === 'number' && n >= min && n <= max && Number.isInteger(n * 10);
  if (!measure(p.heightCm, 100, 250)) errors.heightCm = 'Nhập 100–250 cm, tối đa 1 số thập phân.';
  if (!measure(p.weightKg, 20, 500)) errors.weightKg = 'Nhập 20–500 kg, tối đa 1 số thập phân.';
  if (
    !['sedentary', 'light', 'moderate', 'active', 'very_active'].includes(p.activityLevel as string)
  )
    errors.activityLevel = 'Chọn mức vận động.';
  if (p.calorieStrategy === 'custom') {
    const n = p.customCalorieAdjustment;
    if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 1000)
      errors.customCalorieAdjustment = 'Nhập mức điều chỉnh từ -1.000 đến 1.000 kcal.';
  } else if (p.calorieStrategy !== undefined && p.calorieStrategy !== 'suggested')
    errors.calorieStrategy = 'Chọn cách điều chỉnh năng lượng.';
  if (typeof p.timezone !== 'string' || !p.timezone.trim()) errors.timezone = 'Thiếu múi giờ.';
  return errors;
}
export function validProfile(value: unknown) {
  return Object.keys(profileErrors(value)).length === 0;
}
