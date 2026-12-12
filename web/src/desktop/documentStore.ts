import { writeItems } from '../account/storage';
export type DocumentKey='schedule'|'workouts'|'nutrition'|'pantry';

interface StoredDocument<T> {
  key:DocumentKey;
  schemaVersion:number;
  recordVersion:number;
  payload:T;
}

type TauriWindow=Window&{__TAURI__?:{core?:{invoke<T>(command:string,args?:unknown):Promise<T>}}};

const CACHE_KEYS:Record<DocumentKey,string>={
  schedule:'workoutsmart.web.schedule.v2',
  workouts:'workoutsmart.web.workout-sessions.v1',
  nutrition:'workoutsmart.web.nutrition.v1',
  pantry:'workoutsmart.web.pantry.v1',
};

function invoke<T>(command:string,args?:unknown):Promise<T>|undefined {
  return (window as TauriWindow).__TAURI__?.core?.invoke<T>(command,args);
}

export function isNativePersistence():boolean { return !!(window as TauriWindow).__TAURI__?.core?.invoke; }

export async function hydrateNativeDocuments():Promise<void> {
  if(!isNativePersistence())return;
  for(const key of Object.keys(CACHE_KEYS) as DocumentKey[]){
    const document=await invoke<StoredDocument<unknown>|null>('get_document',{key});
    if(document)localStorage.setItem(CACHE_KEYS[key],JSON.stringify(document.payload));
  }
}

export async function persistDocument<T>(key:DocumentKey,schemaVersion:number,payload:T):Promise<T> {
  const native=invoke<StoredDocument<T>>('save_document',{input:{key,schemaVersion,payload}});
  if(native)await native;
  await writeItems({[CACHE_KEYS[key]]:JSON.stringify(payload)});
  return payload;
}

export interface DocumentWrite<T=unknown> { key:DocumentKey; schemaVersion:number; payload:T }

export async function persistDocuments(inputs:DocumentWrite[]):Promise<void> {
  if(!inputs.length||new Set(inputs.map(input=>input.key)).size!==inputs.length)throw new Error('Batch document không hợp lệ');
  const serialized=inputs.map(input=>({key:input.key,value:JSON.stringify(input.payload)}));
  const native=invoke<StoredDocument<unknown>[]>('save_documents',{inputs});
  if(native)await native;
  await writeItems(Object.fromEntries(serialized.map(doc=>[CACHE_KEYS[doc.key],doc.value])));
}
