import { activeSession, loadSessions, saveSession } from './workoutStore';
import { WorkoutSession } from '../domain/workout';

const session: WorkoutSession = {
  id: 'session-1',
  date: '2026-11-23',
  title: 'Tập',
  status: 'active',
  startedAt: '2026-11-23T01:00:00Z',
  snapshot: [{ exerciseId: 'push-up', sets: 1, reps: 10, restSeconds: 60 }],
  sets: [{
    exerciseId: 'push-up', setNumber: 1, reps: 12, weightKg: 10, rir: 2, painScore: 1, completedAt: '2026-11-23T01:05:00Z',
  }],
};

beforeEach(() => localStorage.clear());

test('persists corrections and reloads optional actual-result fields', async () => {
  await saveSession(session);
  await saveSession({ ...session, sets: [{ ...session.sets[0], reps: 14 }] });
  expect(loadSessions()).toHaveLength(1);
  expect(activeSession()?.sets[0]).toMatchObject({ reps: 14, rir: 2, painScore: 1 });
});

test('keeps compatibility with old records and malformed storage', () => {
  localStorage.setItem('workoutsmart.web.workout-sessions.v1', JSON.stringify([{ ...session, sets: [{
    exerciseId: 'push-up', setNumber: 1, reps: 10, weightKg: 5, completedAt: 'old',
  }] }]));
  expect(loadSessions()[0].sets[0]).toMatchObject({ reps: 10, weightKg: 5 });
  localStorage.setItem('workoutsmart.web.workout-sessions.v1', '{broken');
  expect(loadSessions()).toEqual([]);
});

test('reloads execution order, focus, skip and substitution audit', async () => {
  const adjusted: WorkoutSession = {
    ...session,
    sets: [],
    executionOrder: ['push-up'],
    skippedExerciseIds: [],
    focusedExerciseId: 'push-up',
    substitutions: [{
      originalExerciseId: 'push-up',
      replacement: { exerciseId: 'bench-press', sets: 1, reps: 10, restSeconds: 60 },
      changedAt: '2026-11-23T01:02:00Z',
    }],
  };
  await saveSession(adjusted);
  expect(activeSession()).toMatchObject({
    executionOrder: ['push-up'],
    focusedExerciseId: 'push-up',
    substitutions: [{ originalExerciseId: 'push-up' }],
  });
});
