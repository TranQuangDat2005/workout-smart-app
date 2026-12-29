import { Exercise, PlannedExercise, ResolvedDay, SetType } from './schedule';

export interface CompletedSet {
  exerciseId: string;
  setNumber: number;
  reps?: number;
  durationSeconds?: number;
  weightKg: number;
  rpe?: number;
  rir?: number;
  painScore?: number;
  completedAt: string;
  setType?: SetType;
}

export interface WorkoutSession {
  id: string;
  date: string;
  title: string;
  status: 'active' | 'completed';
  startedAt: string;
  endedAt?: string;
  snapshot: PlannedExercise[];
  sets: CompletedSet[];
  executionOrder?: string[];
  skippedExerciseIds?: string[];
  focusedExerciseId?: string;
  substitutions?: SessionSubstitution[];
}

export interface SessionSubstitution {
  originalExerciseId: string;
  replacement: PlannedExercise;
  changedAt: string;
}

export interface SessionExercise {
  slotId: string;
  exercise: PlannedExercise;
  skipped: boolean;
}

const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function inRange(value: number | undefined, minimum: number, maximum: number): boolean {
  return value === undefined || (Number.isFinite(value) && value >= minimum && value <= maximum);
}

export function startSession(day: ResolvedDay, now = new Date()): WorkoutSession {
  if (!day.exercises.length) throw new Error('Hôm nay chưa có bài tập');
  return {
    id: crypto.randomUUID(),
    date: day.date,
    title: day.title,
    status: 'active',
    startedAt: now.toISOString(),
    snapshot: copy(day.exercises),
    sets: [],
    executionOrder: day.exercises.map((item) => item.exerciseId),
    skippedExerciseIds: [],
    substitutions: [],
  };
}

export function sessionExercises(session: WorkoutSession): SessionExercise[] {
  const order = session.executionOrder ?? session.snapshot.map((item) => item.exerciseId);
  const substitutions = session.substitutions ?? [];
  const skipped = new Set(session.skippedExerciseIds ?? []);
  return order.map((slotId) => {
    const original = session.snapshot.find((item) => item.exerciseId === slotId);
    if (!original) throw new Error('Thứ tự session không hợp lệ');
    const replacement = substitutions.find((item) => item.originalExerciseId === slotId)?.replacement;
    return { slotId, exercise: replacement ?? original, skipped: skipped.has(slotId) };
  });
}

export function reorderSessionExercise(
  session: WorkoutSession,
  slotId: string,
  targetIndex: number,
): WorkoutSession {
  if (session.status !== 'active') throw new Error('Buổi tập đã kết thúc');
  const order = sessionExercises(session).map((item) => item.slotId);
  const currentIndex = order.indexOf(slotId);
  if (currentIndex < 0 || targetIndex < 0 || targetIndex >= order.length) {
    throw new Error('Vị trí bài tập không hợp lệ');
  }
  order.splice(targetIndex, 0, order.splice(currentIndex, 1)[0]);
  return { ...session, executionOrder: order };
}

export function setExerciseSkipped(
  session: WorkoutSession,
  slotId: string,
  skipped: boolean,
): WorkoutSession {
  if (session.status !== 'active') throw new Error('Buổi tập đã kết thúc');
  const slot = sessionExercises(session).find((item) => item.slotId === slotId);
  if (!slot) throw new Error('Bài tập không thuộc session snapshot');
  if (skipped && session.sets.some((item) => item.exerciseId === slot.exercise.exerciseId)) {
    throw new Error('Không thể bỏ qua bài đã ghi hiệp');
  }
  const values = new Set(session.skippedExerciseIds ?? []);
  if (skipped) values.add(slotId); else values.delete(slotId);
  return {
    ...session,
    skippedExerciseIds: [...values],
    focusedExerciseId: skipped && session.focusedExerciseId === slotId
      ? undefined
      : session.focusedExerciseId,
  };
}

export function focusExercise(session: WorkoutSession, slotId?: string): WorkoutSession {
  if (session.status !== 'active') throw new Error('Buổi tập đã kết thúc');
  if (slotId) {
    const slot = sessionExercises(session).find((item) => item.slotId === slotId);
    if (!slot || slot.skipped) throw new Error('Không thể focus bài đã bỏ qua');
  }
  return { ...session, focusedExerciseId: slotId };
}

export function substituteExercise(
  session: WorkoutSession,
  slotId: string,
  replacement: Exercise,
  now = new Date(),
): WorkoutSession {
  if (session.status !== 'active') throw new Error('Buổi tập đã kết thúc');
  const slot = sessionExercises(session).find((item) => item.slotId === slotId);
  if (!slot) throw new Error('Bài tập không thuộc session snapshot');
  if (slot.exercise.exerciseId !== slotId) throw new Error('Bài tập đã được thay thế');
  if (session.sets.some((item) => item.exerciseId === slot.exercise.exerciseId)) {
    throw new Error('Không thể thay bài đã ghi hiệp');
  }
  if (replacement.archivedAt) throw new Error('Bài thay thế đã lưu trữ');
  const measureType = slot.exercise.reps === undefined ? 'duration' : 'reps';
  if (replacement.measureType !== measureType) throw new Error('Bài thay thế khác kiểu đo');
  if (sessionExercises(session).some((item) => item.exercise.exerciseId === replacement.id)) {
    throw new Error('Bài thay thế đã có trong session');
  }
  return {
    ...session,
    substitutions: [
      ...(session.substitutions ?? []),
      {
        originalExerciseId: slotId,
        replacement: { ...slot.exercise, exerciseId: replacement.id },
        changedAt: now.toISOString(),
      },
    ],
  };
}

export function recordSet(session: WorkoutSession, set: CompletedSet): WorkoutSession {
  if (session.status !== 'active') throw new Error('Buổi tập đã kết thúc');
  const slot = sessionExercises(session).find((item) => item.exercise.exerciseId === set.exerciseId);
  const target = slot?.exercise;
  if (!target) throw new Error('Bài tập không thuộc session snapshot');
  if (slot.skipped) throw new Error('Bài tập đã được bỏ qua');
  if (!Number.isInteger(set.setNumber) || set.setNumber < 1 || set.setNumber > target.sets) {
    throw new Error('Số hiệp không hợp lệ');
  }
  if (!Number.isFinite(set.weightKg) || set.weightKg < 0) throw new Error('Khối lượng không hợp lệ');
  if (set.setType !== undefined && !['normal','warm_up','drop_set'].includes(set.setType)) throw new Error('Kiểu hiệp không hợp lệ');
  if (!inRange(set.rpe, 1, 10) || !inRange(set.rir, 0, 10) || !inRange(set.painScore, 0, 10)) {
    throw new Error('RPE, RIR hoặc mức đau không hợp lệ');
  }

  if (target.reps !== undefined) {
    if (!Number.isInteger(set.reps) || set.reps! < 1 || set.reps! > 10000 || set.durationSeconds !== undefined) {
      throw new Error('Bài theo số lần cần reps thực tế hợp lệ');
    }
  } else if (target.durationSeconds !== undefined) {
    if (!Number.isInteger(set.durationSeconds) || set.durationSeconds! < 1 || set.durationSeconds! > 86400 || set.reps !== undefined) {
      throw new Error('Bài theo thời lượng cần số giây thực tế hợp lệ');
    }
  } else {
    throw new Error('Snapshot thiếu kiểu đo bài tập');
  }

  const sets = session.sets.filter(
    (item) => !(item.exerciseId === set.exerciseId && item.setNumber === set.setNumber),
  );
  return {
    ...session,
    sets: [...sets, set].sort(
      (a, b) => a.exerciseId.localeCompare(b.exerciseId) || a.setNumber - b.setNumber,
    ),
  };
}

export function completeSession(session: WorkoutSession, now = new Date()): WorkoutSession {
  if (!session.sets.length) throw new Error('Cần hoàn thành ít nhất một hiệp');
  return { ...session, status: 'completed', endedAt: now.toISOString() };
}

export function trainingVolume(session: WorkoutSession): number {
  return session.sets.filter(set=>set.setType!=='warm_up').reduce((sum, set) => sum + (set.reps ?? 0) * set.weightKg, 0);
}

export function nextSetNumber(session: WorkoutSession, exerciseId: string): number {
  return session.sets
    .filter((set) => set.exerciseId === exerciseId)
    .reduce((maximum, set) => Math.max(maximum, set.setNumber), 0) + 1;
}
