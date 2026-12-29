import { attachAccount } from '../../account/storage';
import { createCustomExercise, initialSchedule } from '../../domain/schedule';
import { buildRequest, scopeNames } from './coachContext';
import { commitEdit, readReply } from './coachEdit';

const savedFetch = global.fetch;
afterEach(()=>{global.fetch=savedFetch;});
const profile = {
  displayName: 'Local only',
  age: 31,
  weightKg: 70,
  heightCm: 170,
  sex: 'male' as const,
  goalType: 'maintain' as const,
  activityLevel: 'moderate' as const,
  timezone: 'Asia/Ho_Chi_Minh',
};
const exercise = {
  name: 'Squat',
  muscleGroup: 'Đùi',
  equipment: 'Tạ',
  measureType: 'reps' as const,
};
const schedule = createCustomExercise(createCustomExercise(initialSchedule(), exercise), {
  ...exercise,
  name: 'Plank',
  measureType: 'duration',
});
const base = { profile, schedule };
const days = [
  [['Squat', 3, 10, 45]],
  [],
  [['Plank', 2, 30, 20]],
  [],
  [],
  [],
  [['Squat', 2, 12, 30]],
];
const week = { op: 'week', days };
const changes = [
  { op: 'profile', weightKg: 69 },
  week,
  { op: 'target', proteinPct: 30, carbPct: 45, fatPct: 25 },
];
const batch = { op: 'batch', changes };
const parse = async (value: unknown, scopes = scopeNames) =>
  readReply(
    'Bản nháp\nWS_EDIT ' + JSON.stringify(value),
    (await buildRequest('Lập lịch tuần', base, scopes)).snapshot,
  );
const actions = () => ({
  saveSchedule: jest.fn(),
  scheduleSaved: jest.fn(),
  profileSaved: jest.fn(),
  nutritionSaved: jest.fn(),
});
afterEach(() => {
  attachAccount(undefined);
  localStorage.clear();
});
test('weekly plan maps Monday to Sunday, distinguishes duration, preserves non-default dates and saves once', async () => {
  const { edit } = await parse(week);
  expect(edit?.rows).toHaveLength(7);
  expect(edit?.rows?.[1].after).toBe('Nghỉ');
  const callbacks = actions();
  expect(callbacks.saveSchedule).not.toHaveBeenCalled();
  await commitEdit(edit!, base, callbacks);
  expect(callbacks.saveSchedule).toHaveBeenCalledTimes(1);
  const result = callbacks.saveSchedule.mock.calls[0][0];
  expect(
    result.defaultWeek.days.find((d: { weekday: number }) => d.weekday === 3).exercises[0]
      .durationSeconds,
  ).toBe(30);
  expect(result.defaultWeek.days[0].exercises[0].reps).toBe(12);
  expect(result.defaultWeek.days[1].exercises[0].reps).toBe(10);
  expect(result.campaigns).toBe(schedule.campaigns);
  expect(result.exceptions).toBe(schedule.exceptions);
  expect(schedule.defaultWeek.days[1].exercises).toHaveLength(0);
});
test('rejects the entire plan for missing groups, an unknown or repeated exercise, invalid values, missing days or no sessions', async () => {
  for (const first of [
    [['Absent', 1, 2, 30]],
    [...days[0], ...days[0]],
    [['Squat', -1, 2, 30]],
    [['Squat', 3, 4]],
  ]) {
    expect((await parse({ op: 'week', days: [first, ...days.slice(1)] })).edit).toBeUndefined();
  }
  for (const invalid of [days.slice(1), days.map(() => [])]) {
    expect((await parse({ op: 'week', days: invalid })).edit).toBeUndefined();
  }
  expect((await parse(week, ['schedule'])).edit).toBeUndefined();
  expect((await parse(batch, ['schedule', 'library', 'profile'])).edit).toBeUndefined();
  expect(
    (await parse({ op: 'batch', changes: [week, { op: 'add', weekday: 2, name: 'Squat' }] })).edit,
  ).toBeUndefined();
  expect((await parse({ op: 'batch', changes: [batch] })).edit).toBeUndefined();
});
test('one batch writes profile, history, weekly schedule and nutrition through one atomic account request', async () => {
  const write = jest.fn().mockResolvedValue({ok:true,json:async()=>({version:2})});
  global.fetch=write;
  attachAccount({ email: 'demo', version: 1, documents: {} });
  const { edit } = await parse(batch);
  const callbacks = actions();
  expect(write).not.toHaveBeenCalled();
  await commitEdit(edit!, base, callbacks);
  expect(write).toHaveBeenCalledTimes(1);
  expect(
    Object.keys(JSON.parse(write.mock.calls[0][1].body).changes),
  ).toHaveLength(4);
  expect(callbacks.profileSaved).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 69 }));
  expect(callbacks.scheduleSaved).toHaveBeenCalledTimes(1);
  expect(callbacks.nutritionSaved).toHaveBeenCalledTimes(1);
  expect(callbacks.saveSchedule).not.toHaveBeenCalled();
});
test('failed or stale writes never publish partially updated UI', async () => {
  const write = jest.fn(async () => {
    throw Error('conflict');
  });
  global.fetch=write;
  attachAccount({ email: 'demo', version: 1, documents: {} });
  const { edit } = await parse(batch);
  const callbacks = actions();
  await expect(
    commitEdit(edit!, { ...base, schedule: { ...schedule } }, callbacks),
  ).rejects.toThrow('thay đổi');
  expect(write).not.toHaveBeenCalled();
  await expect(commitEdit(edit!, base, callbacks)).rejects.toThrow('conflict');
  for (const cb of Object.values(callbacks)) expect(cb).not.toHaveBeenCalled();
});
test('multiple schedule changes compose against the proposed state', async () => {
  const { edit } = await parse({
    op: 'batch',
    changes: [
      { op: 'create', ...exercise, name: 'Row' },
      { op: 'add', name: 'Row', weekday: 1 },
      { op: 'set', name: 'Row', weekday: 1, sets: 4 },
    ],
  });
  const callbacks = actions();
  await commitEdit(edit!, base, callbacks);
  expect(callbacks.saveSchedule.mock.calls[0][0].defaultWeek.days[1].exercises[0].sets).toBe(4);
  expect(callbacks.saveSchedule).toHaveBeenCalledTimes(1);
});

test('a truncated or invalid model output keeps a retry available without a partial edit', async () => {
  const { snapshot } = await buildRequest('Lập lịch tuần', base, scopeNames);
  for (const message of ['WS_EDIT {"op":"week","days":[', 'WS_EDIT {"op":"week","days":[]}']) {
    const result = readReply(message, snapshot);
    expect(result.invalid).toBe(true);
    expect(result.edit).toBeUndefined();
  }
  expect(readReply('Cần thêm thông tin', snapshot).invalid).toBeUndefined();
});
