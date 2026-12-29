import { profileErrors } from '../domain/profileRules';
import { readItem, writeItems } from '../account/storage';
export type GoalType = 'maintain' | 'weight_loss' | 'muscle_gain' | 'endurance';
export type CalorieStrategy = 'suggested' | 'custom';
export interface ProfileInput { displayName: string; age?: number; heightCm?: number; weightKg?: number; goalType: GoalType; sex?: 'male'|'female'; activityLevel?: 'sedentary'|'light'|'moderate'|'active'|'very_active'; calorieStrategy?: CalorieStrategy; customCalorieAdjustment?: number; timezone: string }
type TauriWindow = Window & { __TAURI__?: { core?: { invoke<T>(command: string, args?: unknown): Promise<T> } } };
const PROFILE_KEY = 'workoutsmart.web.profile.v1';
const HISTORY_KEY = 'workoutsmart.web.profile-history.v1';

export function normalizeProfile(input: ProfileInput): ProfileInput {
  const first = Object.values(profileErrors(input))[0];
  if(first)throw new Error(first);
  const result = { ...input, calorieStrategy: input.calorieStrategy ?? 'suggested', displayName: input.displayName.trim(), timezone: input.timezone.trim() };
  if (result.calorieStrategy === 'suggested') result.customCalorieAdjustment = undefined;
  return result;
}

function tauriInvoke<T>(command: string, args?: unknown): Promise<T> | undefined {
  const api = (window as TauriWindow).__TAURI__?.core?.invoke;
  return api?.<T>(command, args);
}

export async function getProfile(): Promise<ProfileInput | null> {
  const desktop = tauriInvoke<ProfileInput | null>('get_profile');
  if (desktop) return desktop;
  const value = readItem(PROFILE_KEY);
  return value ? JSON.parse(value) as ProfileInput : null;
}

export async function saveProfile(input: ProfileInput): Promise<ProfileInput> {
  const normalized = normalizeProfile(input);
  const desktop = tauriInvoke<ProfileInput>('save_profile', { input: normalized });
  if (desktop) return desktop;
  await writeItems(profileDocuments(normalized));
  return normalized;
}

export function profileDocuments(normalized: ProfileInput) {
  const history = JSON.parse(readItem(HISTORY_KEY) ?? '[]') as unknown[];
  history.push({ profile: normalized, recordedAt: new Date().toISOString() });
  return {[PROFILE_KEY]:JSON.stringify(normalized),[HISTORY_KEY]:JSON.stringify(history)};
}

export interface ProfileSnapshot { profile: ProfileInput; recordedAt: string }

// Only the web runtime stores this history as a document. Desktop keeps its
// history natively, where no command reads it back yet, so this yields nothing there.
export function loadProfileHistory(): ProfileSnapshot[] {
  try {
    const value: unknown = JSON.parse(readItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(value) ? value as ProfileSnapshot[] : [];
  } catch {
    return [];
  }
}
