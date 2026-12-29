import {
  addExerciseToDay,
  archiveCustomExercise,
  restoreCustomExercise,
  removePlannedExercise,
  attachExerciseMedia,
  cancelCampaign,
  createCampaign,
  createCustomExercise,
  endCampaignEarly,
  initialSchedule,
  filterExercises,
  pauseCampaign,
  reorderCampaign,
  reorderPlannedExercise,
  resolveDay,
  resumeCampaign,
  rolloverCampaigns,
  setRestException,
  updateCustomExercise,
  updatePlannedExercise,
} from './schedule';
import type { ScheduleState } from './schedule';

const withTestLibrary = (state: ScheduleState): ScheduleState => ({ ...state, library: [
  { id: 'push-up', name: 'Chống đẩy', muscleGroup: 'Ngực', equipment: 'Cơ thể', measureType: 'reps', source: 'seed' },
  { id: 'squat', name: 'Squat', muscleGroup: 'Chân', equipment: 'Cơ thể', measureType: 'reps', source: 'seed' },
  { id: 'plank', name: 'Plank', muscleGroup: 'Bụng', equipment: 'Cơ thể', measureType: 'duration', source: 'seed' },
] });

test('day exception wins over campaign and default week', () => {
  let state=addExerciseToDay(withTestLibrary(initialSchedule()),1,'push-up');
  state=createCampaign(state,'Chiến dịch','2026-11-23',2);
  state=rolloverCampaigns(state,'2026-11-23');
  state=setRestException(state,'2026-11-23');
  expect(resolveDay(state,'2026-11-23')).toMatchObject({source:'exception',title:'Ngày nghỉ',exercises:[]});
});

test('campaign keeps a snapshot when default week changes', () => {
  let state=addExerciseToDay(withTestLibrary(initialSchedule()),1,'push-up');
  state=createCampaign(state,'A','2026-11-23',1);
  state=addExerciseToDay(state,1,'squat');
  state=rolloverCampaigns(state,'2026-11-23');
  expect(resolveDay(state,'2026-11-23').exercises.map(item=>item.exerciseId)).toEqual(['push-up']);
});

test('campaign duration and rollover are deterministic', () => {
  let state=createCampaign(initialSchedule(),'A','2026-11-23',1);
  state=createCampaign(state,'B','2026-11-23',2);
  state=rolloverCampaigns(state,'2026-11-23');
  expect(state.campaigns[0]).toMatchObject({status:'active',plannedEndOn:'2026-11-29'});
  state=rolloverCampaigns(state,'2026-11-30');
  expect(state.campaigns.map(item=>item.status)).toEqual(['completed','active']);
  expect(rolloverCampaigns(state,'2026-11-30')).toBe(state);
});

test('future campaign remains queued until its start date', () => {
  const queued=createCampaign(initialSchedule(),'Tương lai','2027-01-10',1);
  expect(rolloverCampaigns(queued,'2027-01-09')).toBe(queued);
  expect(rolloverCampaigns(queued,'2027-01-10').campaigns[0].status).toBe('active');
});

test('pause uses default schedule and resume extends by paused local dates', () => {
  let state=addExerciseToDay(withTestLibrary(initialSchedule()),0,'push-up');
  state=createCampaign(state,'A','2026-03-07',1);
  state=rolloverCampaigns(state,'2026-03-07');
  const id=state.campaigns[0].id;
  state=pauseCampaign(state,id,'2026-03-08');
  expect(resolveDay(state,'2026-03-08').source).toBe('default');
  state=resumeCampaign(state,id,'2026-03-10');
  expect(state.campaigns[0]).toMatchObject({status:'active',plannedEndOn:'2026-03-15'});
});

test('early completion keeps current day and rolls over on the next date', () => {
  let state=createCampaign(initialSchedule(),'A','2026-11-23',2);
  state=rolloverCampaigns(state,'2026-11-23');
  state=endCampaignEarly(state,state.campaigns[0].id,'2026-11-25');
  expect(resolveDay(state,'2026-11-25').source).toBe('campaign');
  expect(rolloverCampaigns(state,'2026-11-25')).toBe(state);
  expect(rolloverCampaigns(state,'2026-11-26').campaigns[0].status).toBe('completed');
});

test('queued cancellation reindexes queue and active cancellation applies next day', () => {
  let state=createCampaign(initialSchedule(),'A','2026-11-23',1);
  state=createCampaign(state,'B','2026-11-23',1);
  state=cancelCampaign(state,state.campaigns[0].id,'2026-11-22');
  expect(state.campaigns).toEqual(expect.arrayContaining([
    expect.objectContaining({name:'A',status:'cancelled'}),
    expect.objectContaining({name:'B',status:'queued',queuePosition:1}),
  ]));
  state=rolloverCampaigns(state,'2026-11-23');
  const active=state.campaigns.find(item=>item.status==='active')!;
  state=cancelCampaign(state,active.id,'2026-11-24');
  expect(resolveDay(state,'2026-11-24').source).toBe('campaign');
  expect(rolloverCampaigns(state,'2026-11-25').campaigns.find(item=>item.id===active.id)?.status).toBe('cancelled');
});

test('reorder requires current queue version and only moves queued campaigns', () => {
  let state=createCampaign(initialSchedule(),'A','2026-11-23',1);
  state=createCampaign(state,'B','2026-11-23',1);
  const staleVersion=state.campaignQueueVersion-1;
  expect(()=>reorderCampaign(state,state.campaigns[1].id,-1,staleVersion)).toThrow('tải lại');
  state=reorderCampaign(state,state.campaigns[1].id,-1,state.campaignQueueVersion);
  expect(state.campaigns.find(item=>item.name==='B')?.queuePosition).toBe(1);
});

test('duration remains seven local dates across a DST boundary', () => {
  let state=createCampaign(initialSchedule(),'DST','2026-03-07',1);
  state=rolloverCampaigns(state,'2026-03-07');
  expect(state.campaigns[0].plannedEndOn).toBe('2026-03-13');
});

test('empty queue resolves the default week', () => {
  expect(resolveDay(initialSchedule(),'2026-11-23').source).toBe('default');
});

test('custom exercise supports create edit archive while seed content is protected',()=>{
  let state=createCustomExercise(withTestLibrary(initialSchedule()),{name:'  Hip thrust ',muscleGroup:'Mông',equipment:'Tạ đòn',measureType:'reps'});
  const custom=state.library.find(item=>item.name==='Hip thrust')!;
  expect(custom).toMatchObject({source:'custom',measureType:'reps'});
  state=updateCustomExercise(state,custom.id,{name:'Hip thrust đòn',muscleGroup:'Mông',equipment:'Tạ đòn',measureType:'reps'});
  expect(state.library.find(item=>item.id===custom.id)?.name).toBe('Hip thrust đòn');
  expect(()=>updateCustomExercise(state,'push-up',{name:'Khác',muscleGroup:'Ngực',equipment:'Không',measureType:'reps'})).toThrow('hệ thống');
  state=archiveCustomExercise(state,custom.id,new Date('2026-11-21T00:00:00Z'));
  expect(filterExercises(state.library,{}).some(item=>item.id===custom.id)).toBe(false);
  expect(filterExercises(state.library,{includeArchived:true}).find(item=>item.id===custom.id)?.archivedAt).toBeDefined();
});

test('combined filters and duplicate-name validation are deterministic',()=>{
  const state=createCustomExercise(initialSchedule(),{name:'Row dây',muscleGroup:'Lưng',equipment:'Dây kháng lực',measureType:'reps'});
  expect(()=>createCustomExercise(state,{name:'row DÂY',muscleGroup:'Lưng',equipment:'Dây',measureType:'reps'})).toThrow('tồn tại');
  expect(filterExercises(state.library,{query:'row',muscleGroup:'Lưng',equipment:'Dây kháng lực',measureType:'reps'}).map(item=>item.name)).toEqual(['Row dây']);
  expect(filterExercises(state.library,{measureType:'duration'}).every(item=>item.measureType==='duration')).toBe(true);
});

test('planned targets edit by measure type and reorder without losing values',()=>{
  let state=addExerciseToDay(withTestLibrary(initialSchedule()),1,'push-up');
  state=addExerciseToDay(state,1,'plank');
  state=updatePlannedExercise(state,1,0,{sets:4,reps:8,restSeconds:90});
  expect(()=>updatePlannedExercise(state,1,1,{sets:1,reps:10,restSeconds:30})).toThrow('thời lượng');
  state=updatePlannedExercise(state,1,1,{sets:2,durationSeconds:45,restSeconds:30});
  state=reorderPlannedExercise(state,1,1,-1);
  expect(state.defaultWeek.days[1].exercises).toEqual([
    expect.objectContaining({exerciseId:'plank',sets:2,durationSeconds:45}),
    expect.objectContaining({exerciseId:'push-up',sets:4,reps:8}),
  ]);
});

test('managed media can only attach to active custom exercise',()=>{
  let state=createCustomExercise(initialSchedule(),{name:'Media exercise',muscleGroup:'Vai',equipment:'Dây',measureType:'reps'});
  const custom=state.library.find(item=>item.source==='custom')!;
  state=attachExerciseMedia(state,custom.id,`media-${'a'.repeat(64)}`);
  expect(state.library.find(item=>item.id===custom.id)?.mediaId).toBe(`media-${'a'.repeat(64)}`);
  expect(()=>attachExerciseMedia(state,'push-up',`media-${'b'.repeat(64)}`)).toThrow('tùy chỉnh');
});

test('removing from a day and removing from the library are independent and reversible',()=>{
 const input={name:'Hip thrust',equipment:'Tạ',muscleGroup:'Mông',measureType:'reps' as const};
 const base=createCustomExercise(initialSchedule(),input);
 const id=base.library[0].id;
 const scheduled=addExerciseToDay(addExerciseToDay(base,1,id),2,id);
 const removed=removePlannedExercise(scheduled,1,0);
 expect(removed.defaultWeek.days[1].exercises).toHaveLength(0);
 expect(removed.defaultWeek.days[2].exercises).toHaveLength(1);
 expect(removed.library).toEqual(base.library);
 expect(()=>removePlannedExercise(removed,1,0)).toThrow();
 const archived=archiveCustomExercise(scheduled,id);
 expect(archived.defaultWeek).toEqual(scheduled.defaultWeek);
 expect(filterExercises(archived.library,{})).toHaveLength(0);
 expect(restoreCustomExercise(archived,id)).toEqual(scheduled);
 expect(()=>restoreCustomExercise(createCustomExercise(archived,input),id)).toThrow('đã tồn tại');
});
