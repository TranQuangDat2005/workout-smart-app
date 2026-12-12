import {
  completeSession,
  focusExercise,
  nextSetNumber,
  recordSet,
  reorderSessionExercise,
  sessionExercises,
  setExerciseSkipped,
  startSession,
  substituteExercise,
  trainingVolume,
} from './workout';

const repetitionDay = {
  date: '2026-11-23',
  title: 'Thứ hai',
  source: 'default' as const,
  exercises: [{ exerciseId: 'push-up', sets: 3, reps: 10, restSeconds: 60 }],
};
const durationDay = {
  ...repetitionDay,
  exercises: [{ exerciseId: 'plank', sets: 1, durationSeconds: 60, restSeconds: 30 }],
};

beforeAll(() => Object.defineProperty(globalThis.crypto, 'randomUUID', {
  value: () => 'session-1',
  configurable: true,
}));

test('creates an immutable session snapshot', () => {
  const session = startSession(repetitionDay);
  repetitionDay.exercises[0].sets = 5;
  expect(session.snapshot[0].sets).toBe(3);
  repetitionDay.exercises[0].sets = 3;
});

test('upserts corrected actual results and computes volume', () => {
  let session = startSession(repetitionDay);
  session = recordSet(session, {
    exerciseId: 'push-up', setNumber: 1, reps: 10, weightKg: 5, completedAt: 'a', rpe: 8,
  });
  session = recordSet(session, {
    exerciseId: 'push-up', setNumber: 1, reps: 12, weightKg: 5, completedAt: 'a', rir: 2, painScore: 1,
  });
  expect(session.sets).toEqual([expect.objectContaining({ reps: 12, rir: 2, painScore: 1 })]);
  expect(trainingVolume(session)).toBe(60);
  expect(nextSetNumber(session, 'push-up')).toBe(2);
});

test('excludes warm-up sets from training volume', () => {
  let session = startSession(repetitionDay);
  session = recordSet(session, {
    exerciseId: 'push-up', setNumber: 1, reps: 10, weightKg: 20,
    completedAt: 'a', setType: 'warm_up',
  });
  session = recordSet(session, {
    exerciseId: 'push-up', setNumber: 2, reps: 10, weightKg: 20,
    completedAt: 'b', setType: 'normal',
  });
  expect(trainingVolume(session)).toBe(200);
});

test('requires the actual measure matching the snapshot', () => {
  const repetition = startSession(repetitionDay);
  expect(() => recordSet(repetition, {
    exerciseId: 'push-up', setNumber: 1, durationSeconds: 30, weightKg: 0, completedAt: 'a',
  })).toThrow('reps thực tế');

  const duration = startSession(durationDay);
  const recorded = recordSet(duration, {
    exerciseId: 'plank', setNumber: 1, durationSeconds: 75, weightKg: 0, completedAt: 'a',
  });
  expect(recorded.sets[0].durationSeconds).toBe(75);
  expect(() => recordSet(duration, {
    exerciseId: 'plank', setNumber: 1, reps: 10, weightKg: 0, completedAt: 'a',
  })).toThrow('số giây thực tế');
});

test('never records a fifth set when the exercise target is four sets', () => {
  const fourSetDay = { ...repetitionDay, exercises: [{ ...repetitionDay.exercises[0], sets: 4 }] };
  let session = startSession(fourSetDay);
  for (let setNumber = 1; setNumber <= 4; setNumber += 1) {
    session = recordSet(session, { exerciseId: 'push-up', setNumber, reps: 10, weightKg: 0, completedAt: `set-${setNumber}` });
  }
  expect(nextSetNumber(session, 'push-up')).toBe(5);
  expect(() => recordSet(session, { exerciseId: 'push-up', setNumber: 5, reps: 10, weightKg: 0, completedAt: 'set-5' })).toThrow('Số hiệp không hợp lệ');
  expect(session.sets).toHaveLength(4);
});

test.each([
  { rpe: 0 },
  { rir: 11 },
  { painScore: -1 },
])('rejects invalid optional effort or pain values: %o', (invalid) => {
  expect(() => recordSet(startSession(repetitionDay), {
    exerciseId: 'push-up', setNumber: 1, reps: 10, weightKg: 0, completedAt: 'a', ...invalid,
  })).toThrow('RPE, RIR hoặc mức đau');
});

test('requires a set before completion', () => {
  expect(() => completeSession(startSession(repetitionDay))).toThrow();
});

test('reorders, skips and focuses without mutating the start snapshot', () => {
  const day = {
    ...repetitionDay,
    exercises: [
      ...repetitionDay.exercises,
      { exerciseId: 'squat', sets: 2, reps: 8, restSeconds: 90 },
    ],
  };
  const started = startSession(day);
  const reordered = reorderSessionExercise(started, 'squat', 0);
  expect(reordered.executionOrder).toEqual(['squat', 'push-up']);
  expect(started.snapshot.map((item) => item.exerciseId)).toEqual(['push-up', 'squat']);

  const skipped = setExerciseSkipped(reordered, 'push-up', true);
  expect(sessionExercises(skipped).find((item) => item.slotId === 'push-up')?.skipped).toBe(true);
  expect(() => focusExercise(skipped, 'push-up')).toThrow('đã bỏ qua');
  expect(focusExercise(skipped, 'squat').focusedExerciseId).toBe('squat');
  expect(focusExercise(skipped).focusedExerciseId).toBeUndefined();
});

test('audits a same-measure substitution and records against its copied target', () => {
  const started = startSession(repetitionDay);
  const substituted = substituteExercise(started, 'push-up', {
    id: 'bench-press',
    name: 'Đẩy ngực',
    muscleGroup: 'Ngực',
    equipment: 'Tạ',
    measureType: 'reps',
  }, new Date('2026-11-23T02:00:00Z'));
  expect(started.snapshot[0].exerciseId).toBe('push-up');
  expect(sessionExercises(substituted)[0].exercise.exerciseId).toBe('bench-press');
  expect(substituted.substitutions?.[0]).toMatchObject({
    originalExerciseId: 'push-up',
    changedAt: '2026-11-23T02:00:00.000Z',
  });
  expect(recordSet(substituted, {
    exerciseId: 'bench-press', setNumber: 1, reps: 9, weightKg: 30, completedAt: 'a',
  }).sets).toHaveLength(1);
  expect(() => recordSet(substituted, {
    exerciseId: 'push-up', setNumber: 1, reps: 9, weightKg: 0, completedAt: 'a',
  })).toThrow('không thuộc');
});

test('rejects ambiguous skip and invalid substitutions', () => {
  const recorded = recordSet(startSession(repetitionDay), {
    exerciseId: 'push-up', setNumber: 1, reps: 10, weightKg: 0, completedAt: 'a',
  });
  expect(() => setExerciseSkipped(recorded, 'push-up', true)).toThrow('đã ghi hiệp');
  expect(() => substituteExercise(recorded, 'push-up', {
    id: 'plank', name: 'Plank', muscleGroup: 'Bụng', equipment: 'Cơ thể', measureType: 'duration',
  })).toThrow('đã ghi hiệp');
  expect(() => substituteExercise(startSession(repetitionDay), 'push-up', {
    id: 'plank', name: 'Plank', muscleGroup: 'Bụng', equipment: 'Cơ thể', measureType: 'duration',
  })).toThrow('khác kiểu đo');
});
