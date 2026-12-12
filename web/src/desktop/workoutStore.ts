import { readItem } from '../account/storage';
import { WorkoutSession } from '../domain/workout';
import { persistDocument } from './documentStore';

const KEY = 'workoutsmart.web.workout-sessions.v1';

export function loadSessions(): WorkoutSession[] {
  try {
    const value: unknown = JSON.parse(readItem(KEY) ?? '[]');
    return Array.isArray(value) ? value as WorkoutSession[] : [];
  } catch {
    return [];
  }
}

export async function saveSession(session: WorkoutSession): Promise<WorkoutSession> {
  const sessions = loadSessions().filter((item) => item.id !== session.id);
  sessions.push(session);
  await persistDocument('workouts',1,sessions);
  return session;
}

export function activeSession(): WorkoutSession | undefined {
  return loadSessions().find((session) => session.status === 'active');
}
