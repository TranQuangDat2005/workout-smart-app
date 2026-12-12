import { BodyMetric, NutritionState, mealNutrition } from './nutrition';
import { CompletedSet, trainingVolume, WorkoutSession } from './workout';

export interface PersonalRecordMark {
  valueKg: number;
  weightKg: number;
  reps: number;
  completedAt: string;
  sessionId: string;
  setNumber: number;
}

export interface ExercisePersonalRecord {
  exerciseId: string;
  weight: PersonalRecordMark;
  estimatedOneRepMax: PersonalRecordMark;
}

export interface StatsSummary {
  sessions: number;
  startedSessions: number;
  sets: number;
  volume: number;
  streakWeeks: number;
  weightChange?: number;
  calories: number;
  macros: { protein: number; carbs: number; fat: number };
  weightStart?: number;
  weightEnd?: number;
  completionAdherence?: number;
  currentStreakWeeks: number;
  calorieTrend: Array<{ date: string; calories: number }>;
  personalRecords: ExercisePersonalRecord[];
}

export interface StatsRange { from: string; to: string }

function mondayKey(iso: string): number {
  const date = new Date(iso);
  const day = (date.getUTCDay() + 6) % 7;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day);
}

export function streakWeeks(sessions: WorkoutSession[]): number {
  const counts = new Map<number, number>();
  sessions.filter((session) => session.status === 'completed').forEach((session) => {
    const key = mondayKey(session.startedAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  const weeks = [...counts]
    .filter(([, count]) => count >= 3)
    .map(([week]) => week)
    .sort((a, b) => a - b);
  let best = 0;
  let current = 0;
  let previous: number | undefined;
  for (const week of weeks) {
    current = previous !== undefined && week - previous === 7 * 86400000 ? current + 1 : 1;
    best = Math.max(best, current);
    previous = week;
  }
  return best;
}

export function streakStatus(sessions: WorkoutSession[], now = new Date()): {
  current: number;
  longest: number;
} {
  const counts = new Map<number, number>();
  sessions.filter((session) => session.status === 'completed').forEach((session) => {
    const key = mondayKey(session.startedAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  const qualifying = [...counts]
    .filter(([, count]) => count >= 3)
    .map(([week]) => week)
    .sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  let previous: number | undefined;
  for (const week of qualifying) {
    run = previous !== undefined && week - previous === 7 * 86400000 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = week;
  }
  const thisWeek = mondayKey(now.toISOString());
  const allowedEnd = counts.get(thisWeek)! >= 3 ? thisWeek : thisWeek - 7 * 86400000;
  let current = 0;
  let cursor = allowedEnd;
  while (counts.get(cursor)! >= 3) {
    current += 1;
    cursor -= 7 * 86400000;
  }
  return { current, longest };
}

function inRange(value: string, range?: StatsRange): boolean {
  const date = value.slice(0, 10);
  return !range || (date >= range.from && date <= range.to);
}

export function estimatedOneRepMax(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isInteger(reps) || reps < 1) {
    throw new Error('Set không hợp lệ để tính estimated 1RM');
  }
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

function newerOrHigher(candidate: PersonalRecordMark, current: PersonalRecordMark): boolean {
  return candidate.valueKg > current.valueKg
    || (candidate.valueKg === current.valueKg && candidate.completedAt > current.completedAt);
}

function mark(set: CompletedSet, sessionId: string, valueKg: number): PersonalRecordMark {
  return {
    valueKg,
    weightKg: set.weightKg,
    reps: set.reps!,
    completedAt: set.completedAt,
    sessionId,
    setNumber: set.setNumber,
  };
}

export function personalRecords(sessions: WorkoutSession[]): ExercisePersonalRecord[] {
  const records = new Map<string, ExercisePersonalRecord>();
  sessions.filter((session) => session.status === 'completed').forEach((session) => {
    session.sets.forEach((set) => {
      if (!Number.isInteger(set.reps) || set.reps! < 1 || set.durationSeconds !== undefined || !Number.isFinite(set.weightKg) || set.weightKg <= 0) return;
      const weight = mark(set, session.id, set.weightKg);
      const oneRepMax = mark(set, session.id, estimatedOneRepMax(set.weightKg, set.reps!));
      const current = records.get(set.exerciseId);
      if (!current) {
        records.set(set.exerciseId, {
          exerciseId: set.exerciseId,
          weight,
          estimatedOneRepMax: oneRepMax,
        });
        return;
      }
      if (newerOrHigher(weight, current.weight)) current.weight = weight;
      if (newerOrHigher(oneRepMax, current.estimatedOneRepMax)) current.estimatedOneRepMax = oneRepMax;
    });
  });
  return [...records.values()].sort((a, b) => a.exerciseId.localeCompare(b.exerciseId));
}

/** Weight points from both places the app has recorded them, oldest first via summarize. */
export function weightHistory(
  metrics: BodyMetric[],
  history: ReadonlyArray<{ profile?: { weightKg?: number }; recordedAt?: string }> = [],
): BodyMetric[] {
  const saved = history.flatMap((entry, index) => {
    const weightKg = entry.profile?.weightKg;
    return typeof weightKg === 'number' && Number.isFinite(weightKg) && weightKg > 0
      && typeof entry.recordedAt === 'string'
      ? [{ id: `profile-${index}`, weightKg, recordedAt: entry.recordedAt }]
      : [];
  });
  return [...metrics, ...saved];
}

export function summarize(
  sessions: WorkoutSession[],
  nutrition: NutritionState,
  range?: StatsRange,
  now = new Date(),
): StatsSummary {
  if (range && (range.from.length !== 10 || range.to.length !== 10 || range.from > range.to)) {
    throw new Error('Khoảng ngày thống kê không hợp lệ');
  }
  const rangedSessions = sessions.filter((session) => inRange(session.date || session.startedAt, range));
  const completed = rangedSessions.filter((session) => session.status === 'completed');
  const metrics = nutrition.metrics
    .filter((metric) => inRange(metric.recordedAt, range))
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const mealTotals = nutrition.meals
    .filter((meal) => meal.status !== 'planned' && inRange(meal.date, range))
    .map((meal) => ({ date: meal.date, nutrition: meal.nutritionSnapshot ?? mealNutrition(meal, nutrition.foods) }));
  const calorieByDate = new Map<string, number>();
  mealTotals.forEach(({ date, nutrition: total }) => {
    calorieByDate.set(date, (calorieByDate.get(date) ?? 0) + total.calories);
  });
  const streak = streakStatus(sessions, now);
  const macroTotals = mealTotals.reduce((total, meal) => ({
    protein: total.protein + meal.nutrition.protein,
    carbs: total.carbs + meal.nutrition.carbs,
    fat: total.fat + meal.nutrition.fat,
  }), { protein: 0, carbs: 0, fat: 0 });
  return {
    sessions: completed.length,
    startedSessions: rangedSessions.length,
    sets: completed.reduce((sum, workout) => sum + workout.sets.length, 0),
    volume: completed.reduce((sum, workout) => sum + trainingVolume(workout), 0),
    streakWeeks: streak.longest,
    currentStreakWeeks: streak.current,
    weightStart: metrics[0]?.weightKg,
    weightEnd: metrics[metrics.length - 1]?.weightKg,
    weightChange: metrics.length > 1
      ? metrics[metrics.length - 1].weightKg - metrics[0].weightKg
      : undefined,
    calories: mealTotals.reduce((sum, meal) => sum + meal.nutrition.calories, 0),
    macros: macroTotals,
    completionAdherence: rangedSessions.length
      ? Math.round(completed.length / rangedSessions.length * 1000) / 10
      : undefined,
    calorieTrend: [...calorieByDate].sort(([a], [b]) => a.localeCompare(b))
      .map(([date, calories]) => ({ date, calories })),
    personalRecords: personalRecords(completed),
  };
}
