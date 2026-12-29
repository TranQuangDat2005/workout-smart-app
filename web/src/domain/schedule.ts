export type MeasureType = 'reps' | 'duration';
export interface Exercise { id: string; name: string; muscleGroup: string; equipment: string; measureType: MeasureType; source?: 'seed'|'custom'; archivedAt?: string; mediaId?: string }
export interface ExerciseInput { name:string; muscleGroup:string; equipment:string; measureType:MeasureType }
export interface ExerciseFilter { query?:string; muscleGroup?:string; equipment?:string; measureType?:MeasureType; includeArchived?:boolean }
export type SetType = 'normal'|'warm_up'|'drop_set';
export interface SetTarget { setNumber:number; reps?:number; durationSeconds?:number; weightKg?:number; setType:SetType }
export interface PlannedExercise { exerciseId: string; sets: number; reps?: number; durationSeconds?: number; restSeconds: number; setTargets?:SetTarget[] }
export interface WorkoutDay { weekday: number; title: string; exercises: PlannedExercise[] }
export interface WeeklyTemplate { id: string; name: string; days: WorkoutDay[] }
export type CampaignStatus = 'draft' | 'queued' | 'active' | 'paused' | 'completed' | 'cancelled';
export interface Campaign {
  id: string;
  name: string;
  status: CampaignStatus;
  queuePosition: number;
  startOn: string;
  durationWeeks: number;
  activatedOn?: string;
  plannedEndOn?: string;
  pauseStartedOn?: string;
  completeAfterOn?: string;
  cancelAfterOn?: string;
  snapshot: WeeklyTemplate;
}
export interface DayException { date: string; title: string; exercises: PlannedExercise[] }
export interface ScheduleState {
  schemaVersion: 2;
  campaignQueueVersion: number;
  library: Exercise[];
  defaultWeek: WeeklyTemplate;
  exceptions: DayException[];
  campaigns: Campaign[];
}
export interface ResolvedDay { date: string; title: string; exercises: PlannedExercise[]; source: 'exception'|'campaign'|'default'; campaignName?: string }

export const VIETNAMESE_WEEKDAYS = ['Chủ nhật','Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy'];
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function initialSchedule(): ScheduleState {
  return {
    schemaVersion: 2,
    campaignQueueVersion: 0,
    library: [],
    exceptions: [],
    campaigns: [],
    defaultWeek: {
      id:'default-week',
      name:'Lịch tuần mặc định',
      days: VIETNAMESE_WEEKDAYS.map((title,weekday) => ({ weekday,title,exercises:[] })),
    },
  };
}

export function localDate(date = new Date()): string {
  const year=date.getFullYear();
  const month=String(date.getMonth()+1).padStart(2,'0');
  const day=String(date.getDate()).padStart(2,'0');
  return `${year}-${month}-${day}`;
}

function dateParts(date: string): [number, number, number] {
  if (!ISO_DATE.test(date)) throw new Error('Ngày phải có định dạng YYYY-MM-DD');
  const [year,month,day]=date.split('-').map(Number);
  const parsed=new Date(Date.UTC(year,month-1,day));
  if (parsed.getUTCFullYear()!==year || parsed.getUTCMonth()!==month-1 || parsed.getUTCDate()!==day) throw new Error('Ngày không hợp lệ');
  return [year,month,day];
}

function dayNumber(date: string): number {
  const [year,month,day]=dateParts(date);
  return Math.floor(Date.UTC(year,month-1,day)/86_400_000);
}

function weekday(date: string): number {
  const [year,month,day]=dateParts(date);
  return new Date(Date.UTC(year,month-1,day)).getUTCDay();
}

function addDays(date: string, amount: number): string {
  const next=new Date((dayNumber(date)+amount)*86_400_000);
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth()+1).padStart(2,'0')}-${String(next.getUTCDate()).padStart(2,'0')}`;
}

function daysBetween(from: string, to: string): number { return dayNumber(to)-dayNumber(from); }
function covers(campaign: Campaign, date: string): boolean { return !!campaign.activatedOn && !!campaign.plannedEndOn && date>=campaign.activatedOn && date<=campaign.plannedEndOn; }
function queued(campaigns: Campaign[]): Campaign[] { return campaigns.filter(item=>item.status==='queued').sort((a,b)=>a.queuePosition-b.queuePosition); }
function reindexQueue(campaigns: Campaign[]): void { queued(campaigns).forEach((item,index)=>{item.queuePosition=index+1;}); }
function findCampaign(campaigns: Campaign[], id: string): Campaign {
  const campaign=campaigns.find(item=>item.id===id);
  if (!campaign) throw new Error('Không tìm thấy Campaign');
  return campaign;
}

export function resolveDay(state: ScheduleState, date: string): ResolvedDay {
  const exception=state.exceptions.find(item=>item.date===date);
  if (exception) return { date,title:exception.title,exercises:clone(exception.exercises),source:'exception' };
  const campaign=state.campaigns.find(item=>item.status==='active' && covers(item,date));
  if (campaign) {
    const day=campaign.snapshot.days.find(item=>item.weekday===weekday(date));
    if (!day) throw new Error('Snapshot Campaign thiếu ngày trong tuần');
    return { date,title:day.title,exercises:clone(day.exercises),source:'campaign',campaignName:campaign.name };
  }
  const day=state.defaultWeek.days.find(item=>item.weekday===weekday(date));
  if (!day) throw new Error('Lịch mặc định thiếu ngày trong tuần');
  return { date,title:day.title,exercises:clone(day.exercises),source:'default' };
}

export function createCampaign(state: ScheduleState, name: string, startOn: string, durationWeeks: number): ScheduleState {
  dateParts(startOn);
  if (!name.trim() || name.trim().length>120) throw new Error('Tên chiến dịch cần từ 1 đến 120 ký tự');
  if (!Number.isInteger(durationWeeks) || durationWeeks<1 || durationWeeks>52) throw new Error('Campaign cần tên và thời lượng 1–52 tuần');
  const campaign: Campaign = {
    id:crypto.randomUUID(),
    name:name.trim(),
    status:'queued',
    queuePosition:queued(state.campaigns).length+1,
    startOn,
    durationWeeks,
    snapshot:clone(state.defaultWeek),
  };
  return { ...state,campaignQueueVersion:state.campaignQueueVersion+1,campaigns:[...state.campaigns,campaign] };
}

export function rolloverCampaigns(state: ScheduleState, date: string): ScheduleState {
  dateParts(date);
  const campaigns=clone(state.campaigns);
  let queueChanged=false;
  for (const item of campaigns) {
    if (item.status==='active' && item.completeAfterOn && date>item.completeAfterOn) { item.status='completed'; queueChanged=true; }
    else if ((item.status==='active'||item.status==='paused') && item.cancelAfterOn && date>item.cancelAfterOn) { item.status='cancelled'; queueChanged=true; }
    else if (item.status==='active' && item.plannedEndOn && date>item.plannedEndOn) { item.status='completed'; queueChanged=true; }
  }
  if (!campaigns.some(item=>item.status==='active'||item.status==='paused')) {
    const next=queued(campaigns).find(item=>item.startOn<=date);
    if (next) {
      next.status='active';
      next.activatedOn=date;
      next.plannedEndOn=addDays(date,next.durationWeeks*7-1);
      queueChanged=true;
    }
  }
  if (!queueChanged) return state;
  reindexQueue(campaigns);
  return { ...state,campaignQueueVersion:state.campaignQueueVersion+1,campaigns };
}

export function pauseCampaign(state: ScheduleState, id: string, date: string): ScheduleState {
  dateParts(date);
  const campaigns=clone(state.campaigns);
  const campaign=findCampaign(campaigns,id);
  if (campaign.status!=='active' || !covers(campaign,date)) throw new Error('Chỉ có thể tạm dừng Campaign đang hoạt động');
  campaign.status='paused';
  campaign.pauseStartedOn=date;
  return { ...state,campaigns };
}

export function resumeCampaign(state: ScheduleState, id: string, date: string): ScheduleState {
  dateParts(date);
  const campaigns=clone(state.campaigns);
  const campaign=findCampaign(campaigns,id);
  if (campaign.status!=='paused' || !campaign.pauseStartedOn || !campaign.plannedEndOn) throw new Error('Campaign không ở trạng thái tạm dừng');
  const pausedDays=daysBetween(campaign.pauseStartedOn,date);
  if (pausedDays<0) throw new Error('Ngày tiếp tục phải sau ngày tạm dừng');
  campaign.plannedEndOn=addDays(campaign.plannedEndOn,pausedDays);
  campaign.pauseStartedOn=undefined;
  campaign.status='active';
  return { ...state,campaigns };
}

export function endCampaignEarly(state: ScheduleState, id: string, date: string): ScheduleState {
  dateParts(date);
  const campaigns=clone(state.campaigns);
  const campaign=findCampaign(campaigns,id);
  if (campaign.status!=='active') throw new Error('Chỉ có thể kết thúc sớm Campaign đang hoạt động');
  campaign.completeAfterOn=date;
  return { ...state,campaigns };
}

export function cancelCampaign(state: ScheduleState, id: string, date: string): ScheduleState {
  dateParts(date);
  const campaigns=clone(state.campaigns);
  const campaign=findCampaign(campaigns,id);
  if (campaign.status==='queued'||campaign.status==='draft') {
    campaign.status='cancelled';
    reindexQueue(campaigns);
    return { ...state,campaignQueueVersion:state.campaignQueueVersion+1,campaigns };
  }
  if (campaign.status==='active'||campaign.status==='paused') {
    campaign.cancelAfterOn=date;
    return { ...state,campaigns };
  }
  throw new Error('Campaign đã kết thúc');
}

export function reorderCampaign(state: ScheduleState, id: string, direction: -1|1, expectedVersion: number): ScheduleState {
  if (expectedVersion!==state.campaignQueueVersion) throw new Error('Hàng đợi đã thay đổi; vui lòng tải lại');
  const campaigns=clone(state.campaigns);
  const items=queued(campaigns);
  const index=items.findIndex(item=>item.id===id);
  if (index<0) throw new Error('Chỉ Campaign đang chờ mới có thể đổi thứ tự');
  const target=index+direction;
  if (target<0||target>=items.length) return state;
  const currentPosition=items[index].queuePosition;
  items[index].queuePosition=items[target].queuePosition;
  items[target].queuePosition=currentPosition;
  return { ...state,campaignQueueVersion:state.campaignQueueVersion+1,campaigns };
}

export function setRestException(state: ScheduleState, date: string): ScheduleState {
  dateParts(date);
  const exception: DayException={date,title:'Ngày nghỉ',exercises:[]};
  return { ...state,exceptions:[...state.exceptions.filter(item=>item.date!==date),exception] };
}

export function addExerciseToDay(state: ScheduleState, weekdayNumber: number, exerciseId: string): ScheduleState {
  const exercise=state.library.find(item=>item.id===exerciseId);
  if (!exercise || exercise.archivedAt) throw new Error('Không tìm thấy bài tập đang hoạt động');
  const defaultWeek=clone(state.defaultWeek);
  const day=defaultWeek.days.find(item=>item.weekday===weekdayNumber);
  if (!day) throw new Error('Ngày trong tuần không hợp lệ');
  day.exercises.push({exerciseId,sets:exercise.measureType==='duration'?1:3,reps:exercise.measureType==='reps'?10:undefined,durationSeconds:exercise.measureType==='duration'?60:undefined,restSeconds:60});
  return { ...state,defaultWeek };
}

function exerciseInput(input:ExerciseInput):ExerciseInput {
  const normalized={...input,name:input.name.trim(),muscleGroup:input.muscleGroup.trim(),equipment:input.equipment.trim()};
  if(!normalized.name||normalized.name.length>120||!normalized.muscleGroup||normalized.muscleGroup.length>80||!normalized.equipment||normalized.equipment.length>80||!['reps','duration'].includes(normalized.measureType))throw new Error('Thông tin bài tập không hợp lệ');
  return normalized;
}

export function createCustomExercise(state:ScheduleState,input:ExerciseInput):ScheduleState {
  const value=exerciseInput(input);
  if(state.library.some(item=>!item.archivedAt&&item.name.toLocaleLowerCase('vi')===value.name.toLocaleLowerCase('vi')))throw new Error('Tên bài tập đã tồn tại');
  return {...state,library:[...state.library,{id:crypto.randomUUID(),...value,source:'custom'}]};
}

export function updateCustomExercise(state:ScheduleState,id:string,input:ExerciseInput):ScheduleState {
  const value=exerciseInput(input);
  const current=state.library.find(item=>item.id===id);
  if(!current)throw new Error('Không tìm thấy bài tập');
  if(current.source!=='custom')throw new Error('Không thể sửa bài tập hệ thống');
  if(current.archivedAt)throw new Error('Không thể sửa bài tập đã lưu trữ');
  if(state.library.some(item=>item.id!==id&&!item.archivedAt&&item.name.toLocaleLowerCase('vi')===value.name.toLocaleLowerCase('vi')))throw new Error('Tên bài tập đã tồn tại');
  return {...state,library:state.library.map(item=>item.id===id?{...item,...value}:item)};
}

export function archiveCustomExercise(state:ScheduleState,id:string,now=new Date()):ScheduleState {
  const current=state.library.find(item=>item.id===id);
  if(!current)throw new Error('Không tìm thấy bài tập');
  if(current.source!=='custom')throw new Error('Không thể xóa bài tập hệ thống');
  if(current.archivedAt)return state;
  return {...state,library:state.library.map(item=>item.id===id?{...item,archivedAt:now.toISOString()}:item)};
}

export function restoreCustomExercise(state: ScheduleState, id: string): ScheduleState {
  const current = state.library.find(item => item.id === id);
  if (!current || current.source !== 'custom') throw new Error('Không tìm thấy bài tập cá nhân');
  if (!current.archivedAt) return state;
  if (state.library.some(item => !item.archivedAt && item.name.toLocaleLowerCase('vi') === current.name.toLocaleLowerCase('vi'))) {
    throw new Error('Tên bài tập đã tồn tại. Hãy đổi tên bài trong kho trước khi khôi phục.');
  }
  const restored = { ...current };
  delete restored.archivedAt;
  return { ...state, library: state.library.map(item => item.id === id ? restored : item) };
}

export function removePlannedExercise(state: ScheduleState, weekday: number, index: number): ScheduleState {
  const defaultWeek = clone(state.defaultWeek);
  const day = defaultWeek.days.find(item => item.weekday === weekday);
  if (!day || !Number.isInteger(index) || index < 0 || index >= day.exercises.length) {
    throw new Error('Vị trí bài tập không hợp lệ');
  }
  day.exercises.splice(index, 1);
  return { ...state, defaultWeek };
}

export function attachExerciseMedia(state:ScheduleState,id:string,mediaId:string):ScheduleState {
  const current=state.library.find(item=>item.id===id);
  if(!current||current.source!=='custom'||current.archivedAt)throw new Error('Chỉ bài tập tùy chỉnh đang hoạt động mới nhận media');
  if(!mediaId.startsWith('media-')||mediaId.length!==70)throw new Error('Media ID không hợp lệ');
  return {...state,library:state.library.map(item=>item.id===id?{...item,mediaId}:item)};
}

export function filterExercises(exercises:Exercise[],filter:ExerciseFilter):Exercise[] {
  const query=(filter.query??'').trim().toLocaleLowerCase('vi');
  return exercises.filter(item=>(filter.includeArchived||!item.archivedAt)
    &&(!query||`${item.name} ${item.muscleGroup} ${item.equipment}`.toLocaleLowerCase('vi').includes(query))
    &&(!filter.muscleGroup||item.muscleGroup===filter.muscleGroup)
    &&(!filter.equipment||item.equipment===filter.equipment)
    &&(!filter.measureType||item.measureType===filter.measureType));
}

export function updatePlannedExercise(state:ScheduleState,weekdayNumber:number,index:number,patch:{sets:number;reps?:number;durationSeconds?:number;restSeconds:number}):ScheduleState {
  const defaultWeek=clone(state.defaultWeek);
  const day=defaultWeek.days.find(item=>item.weekday===weekdayNumber);
  const current=day?.exercises[index];
  if(!day||!current)throw new Error('Không tìm thấy planned exercise');
  const exercise=state.library.find(item=>item.id===current.exerciseId);
  if(!exercise||!Number.isInteger(patch.sets)||patch.sets<1||patch.sets>100||!Number.isInteger(patch.restSeconds)||patch.restSeconds<0||patch.restSeconds>3600)throw new Error('Target bài tập không hợp lệ');
  if(exercise.measureType==='reps'&&(!Number.isInteger(patch.reps)||patch.reps!<1||patch.reps!>10000||patch.durationSeconds!==undefined))throw new Error('Bài theo số lần cần reps hợp lệ');
  if(exercise.measureType==='duration'&&(!Number.isInteger(patch.durationSeconds)||patch.durationSeconds!<1||patch.durationSeconds!>86400||patch.reps!==undefined))throw new Error('Bài theo thời lượng cần số giây hợp lệ');
  day.exercises[index]={exerciseId:current.exerciseId,...patch};
  return {...state,defaultWeek};
}

export function reorderPlannedExercise(state:ScheduleState,weekdayNumber:number,index:number,direction:-1|1):ScheduleState {
  const defaultWeek=clone(state.defaultWeek);
  const day=defaultWeek.days.find(item=>item.weekday===weekdayNumber);
  if(!day||index<0||index>=day.exercises.length)throw new Error('Vị trí bài tập không hợp lệ');
  const target=index+direction;
  if(target<0||target>=day.exercises.length)return state;
  [day.exercises[index],day.exercises[target]]=[day.exercises[target],day.exercises[index]];
  return {...state,defaultWeek};
}
