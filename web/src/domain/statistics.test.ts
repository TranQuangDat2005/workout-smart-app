import { estimatedOneRepMax, personalRecords, streakStatus, streakWeeks, summarize, weightHistory } from './statistics';
import { WorkoutSession } from './workout';

const session = (id: string, date: string, status: WorkoutSession['status'] = 'completed'): WorkoutSession => ({
  id,
  date: date.slice(0, 10),
  title: 'Tập',
  status,
  startedAt: date,
  endedAt: status === 'completed' ? date : undefined,
  snapshot: [],
  sets: [{ exerciseId: 'x', setNumber: 1, reps: 10, weightKg: 5, completedAt: date }],
});

test('counts weekly streak threshold and aggregates volume', () => {
  const sessions = [
    session('1', '2026-11-23T01:00:00Z'),
    session('2', '2026-11-24T01:00:00Z'),
    session('3', '2026-11-25T01:00:00Z'),
  ];
  expect(streakWeeks(sessions)).toBe(1);
  const stats = summarize(sessions, { foods: [], meals: [], metrics: [] });
  expect(stats).toMatchObject({ sessions: 3, sets: 3, volume: 150 });
});

test('does not join non-consecutive qualifying weeks', () => {
  const dates = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-23', '2026-11-24', '2026-11-25'];
  expect(streakWeeks(dates.map((date, index) => session(String(index), `${date}T01:00:00Z`)))).toBe(1);
});

test('calculates Epley estimated 1RM rounded to one decimal', () => {
  expect(estimatedOneRepMax(100, 5)).toBe(116.7);
  expect(() => estimatedOneRepMax(0, 5)).toThrow();
});

test('keeps independent weight and e1RM records and chooses newer ties', () => {
  const heavy = session('heavy', '2026-11-23T01:00:00Z');
  heavy.sets = [{ exerciseId: 'squat', setNumber: 1, reps: 1, weightKg: 120, completedAt: '2026-11-23T01:10:00Z' }];
  const volume = session('volume', '2026-11-24T01:00:00Z');
  volume.sets = [{ exerciseId: 'squat', setNumber: 1, reps: 10, weightKg: 100, completedAt: '2026-11-24T01:10:00Z' }];
  const newerTie = session('newer', '2026-11-25T01:00:00Z');
  newerTie.sets = [{ exerciseId: 'squat', setNumber: 2, reps: 10, weightKg: 100, completedAt: '2026-11-25T01:10:00Z' }];

  const [record] = personalRecords([heavy, volume, newerTie]);
  expect(record.weight).toMatchObject({ valueKg: 120, sessionId: 'heavy' });
  expect(record.estimatedOneRepMax).toMatchObject({ valueKg: 133.3, sessionId: 'newer' });
});

test('excludes active, duration and zero-weight sets from PR', () => {
  const active = session('active', '2026-11-23T01:00:00Z', 'active');
  const completed = session('completed', '2026-11-24T01:00:00Z');
  completed.sets = [
    { exerciseId: 'plank', setNumber: 1, durationSeconds: 60, weightKg: 10, completedAt: 'a' },
    { exerciseId: 'push-up', setNumber: 1, reps: 10, weightKg: 0, completedAt: 'b' },
  ];
  expect(personalRecords([active, completed])).toEqual([]);
});

test('returns current and longest calendar streak while current week is in progress', () => {
  const dates = [
    '2026-11-02', '2026-11-03', '2026-11-04',
    '2026-11-09', '2026-11-10', '2026-11-11',
  ];
  expect(streakStatus(
    dates.map((date, index) => session(String(index), `${date}T01:00:00Z`)),
    new Date('2026-11-16T12:00:00Z'),
  )).toEqual({ current: 2, longest: 2 });
});

test('filters inclusive ranges and aggregates weight, macros, trend and completion adherence', () => {
  const active = session('active', '2026-11-24T01:00:00Z', 'active');
  const nutrition = {
    foods: [{ id: 'rice', name: 'Cơm', calories: 100, protein: 2, carbs: 20, fat: 1 }],
    meals: [
      { id: 'm1', date: '2026-11-23', mealNumber: 1, createdAt: 'a', entries: [{ foodId: 'rice', grams: 100 }] },
      { id: 'm2', date: '2026-11-24', mealNumber: 1, createdAt: 'b', entries: [{ foodId: 'rice', grams: 50 }] },
      { id: 'outside', date: '2026-11-25', mealNumber: 1, createdAt: 'c', entries: [{ foodId: 'rice', grams: 100 }] },
    ],
    metrics: [
      { id: 'w1', weightKg: 80, recordedAt: '2026-11-23T08:00:00Z' },
      { id: 'w2', weightKg: 79.5, recordedAt: '2026-11-24T08:00:00Z' },
    ],
  };
  const result = summarize(
    [session('done', '2026-11-23T01:00:00Z'), active],
    nutrition,
    { from: '2026-11-23', to: '2026-11-24' },
  );
  expect(result).toMatchObject({
    sessions: 1,
    startedSessions: 2,
    weightStart: 80,
    weightEnd: 79.5,
    weightChange: -0.5,
    calories: 150,
    macros: { protein: 3, carbs: 30, fat: 1.5 },
    completionAdherence: 50,
  });
  expect(result.calorieTrend).toEqual([
    { date: '2026-11-23', calories: 100 },
    { date: '2026-11-24', calories: 50 },
  ]);
});

test('excludes planned meals and keeps the immutable eaten nutrition snapshot', () => {
  const nutrition = {
    foods: [{ id: 'food', name: 'Đã sửa', calories: 999, protein: 99, carbs: 99, fat: 99 }],
    meals: [
      { id: 'planned', date: '2026-11-23', mealNumber: 1, createdAt: 'a', status: 'planned' as const, entries: [{ foodId: 'food', grams: 100 }] },
      { id: 'eaten', date: '2026-11-23', mealNumber: 2, createdAt: 'b', status: 'eaten' as const, nutritionSnapshot: { calories: 120, protein: 4, carbs: 20, fat: 2 }, entries: [{ foodId: 'food', grams: 100 }] },
    ],
    metrics: [],
  };
  expect(summarize([], nutrition)).toMatchObject({ calories: 120, macros: { protein: 4, carbs: 20, fat: 2 } });
});

test('combines recorded body metrics with weights saved in profile history', () => {
  const metrics = [{ id: 'w1', weightKg: 80, recordedAt: '2026-11-24T08:00:00Z' }];
  const history = [
    { profile: { weightKg: 81 }, recordedAt: '2026-11-23T08:00:00Z' },
    { profile: {}, recordedAt: '2026-11-25T08:00:00Z' },
    { profile: { weightKg: -1 }, recordedAt: '2026-11-26T08:00:00Z' },
    { profile: { weightKg: 79 } },
    { profile: { weightKg: 79.5 }, recordedAt: '2026-11-26T08:00:00Z' },
  ];
  expect(weightHistory(metrics, history).map(({ weightKg }) => weightKg)).toEqual([80, 81, 79.5]);
  expect(weightHistory(metrics)).toEqual(metrics);
});
