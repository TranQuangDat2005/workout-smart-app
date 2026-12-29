import { readItem } from '../account/storage';
import { Campaign, initialSchedule, ScheduleState } from '../domain/schedule';
import { persistDocument } from './documentStore';

const KEY='workoutsmart.web.schedule.v2';
const LEGACY_KEY='workoutsmart.web.schedule.v1';

type LegacySchedule = Partial<Omit<ScheduleState,'schemaVersion'|'campaignQueueVersion'>> & {
  schemaVersion?: number;
  campaignQueueVersion?: number;
};

function isRecord(value: unknown): value is Record<string,unknown> {
  return typeof value==='object' && value!==null;
}

export function migrateSchedule(value: unknown): ScheduleState {
  const fallback=initialSchedule();
  if (!isRecord(value)) return fallback;
  const legacy=value as LegacySchedule;
  const campaigns=Array.isArray(legacy.campaigns)
    ? legacy.campaigns.map((item,index)=>({ ...item,queuePosition:Number.isInteger(item.queuePosition)?item.queuePosition:index+1 } as Campaign))
    : fallback.campaigns;
  const storedLibrary=Array.isArray(legacy.library) ? legacy.library as ScheduleState['library'] : [];
  const storedIds=new Set(storedLibrary.map(item=>item.id));
  const library=[...storedLibrary,...fallback.library.filter(item=>!storedIds.has(item.id))];
  return {
    schemaVersion:2,
    campaignQueueVersion:Number.isInteger(legacy.campaignQueueVersion) ? legacy.campaignQueueVersion as number : 0,
    library,
    defaultWeek:isRecord(legacy.defaultWeek) && Array.isArray(legacy.defaultWeek.days) ? legacy.defaultWeek : fallback.defaultWeek,
    exceptions:Array.isArray(legacy.exceptions) ? legacy.exceptions : fallback.exceptions,
    campaigns,
  };
}

export function loadSchedule(): ScheduleState {
  const current=readItem(KEY);
  const legacy=current===null ? readItem(LEGACY_KEY) : null;
  const raw=current ?? legacy;
  if (raw===null) return initialSchedule();
  try {
    const state=migrateSchedule(JSON.parse(raw));
    if (current===null) {
      localStorage.setItem(KEY,JSON.stringify(state));
      localStorage.removeItem(LEGACY_KEY);
    }
    return state;
  } catch {
    return initialSchedule();
  }
}

export async function saveSchedule(state: ScheduleState): Promise<ScheduleState> {
  return persistDocument('schedule',2,{ ...state,schemaVersion:2 });
}

export function scheduleDocuments(state: ScheduleState) {
  return { [KEY]: JSON.stringify({...state,schemaVersion:2}) };
}
