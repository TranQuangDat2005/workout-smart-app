import { addExerciseToDay, createCampaign, initialSchedule } from '../domain/schedule';
import { loadSchedule, saveSchedule } from './scheduleStore';

const LEGACY_KEY='workoutsmart.web.schedule.v1';
const CURRENT_KEY='workoutsmart.web.schedule.v2';

beforeEach(()=>localStorage.clear());

test('migrates legacy schedule to schema v2 without losing campaign snapshots', () => {
  const state=initialSchedule();
  state.library=[{ id:'push-up', name:'Chống đẩy', muscleGroup:'Ngực', equipment:'Cơ thể', measureType:'reps', source:'seed' }];
  let legacy=addExerciseToDay(state,1,'push-up');
  legacy=createCampaign(legacy,'Legacy','2026-11-23',1);
  const legacyValue={ ...legacy,schemaVersion:undefined,campaignQueueVersion:undefined };
  localStorage.setItem(LEGACY_KEY,JSON.stringify(legacyValue));

  const migrated=loadSchedule();

  expect(migrated.schemaVersion).toBe(2);
  expect(migrated.defaultWeek.days[1].exercises[0].exerciseId).toBe('push-up');
  expect(migrated.campaigns[0].snapshot.days[1].exercises[0].exerciseId).toBe('push-up');
  expect(localStorage.getItem(CURRENT_KEY)).not.toBeNull();
  expect(localStorage.getItem(LEGACY_KEY)).toBeNull();
  expect(loadSchedule()).toEqual(migrated);
});

test('persists schema v2 and recovers from malformed browser data', async () => {
  const state=await saveSchedule(initialSchedule());
  expect(loadSchedule()).toEqual(state);

  localStorage.setItem(CURRENT_KEY,'{malformed');
  expect(loadSchedule()).toMatchObject({schemaVersion:2,campaigns:[]});
});
