import { hydrateNativeDocuments, persistDocument, persistDocuments } from './documentStore';

beforeEach(()=>{
  localStorage.clear();
  delete (window as Window&{__TAURI__?:unknown}).__TAURI__;
});

test('persists browser preview data without native IPC',async()=>{
  await persistDocument('workouts',1,[]);
  expect(localStorage.getItem('workoutsmart.web.workout-sessions.v1')).toBe('[]');
});

test('awaits native save before updating the browser cache',async()=>{
  const order:string[]=[];
  (window as Window&{__TAURI__?:unknown}).__TAURI__={core:{invoke:async(command:string)=>{order.push(command);return {key:'pantry',schemaVersion:1,recordVersion:1,payload:{items:[],consumedKeys:[]}};}}};
  await persistDocument('pantry',1,{items:[],consumedKeys:[]});
  order.push('cached');
  expect(order).toEqual(['save_document','cached']);
});

test('hydrates native documents before render',async()=>{
  (window as Window&{__TAURI__?:unknown}).__TAURI__={core:{invoke:async(_command:string,args:{key:string})=>args.key==='workouts'?{key:'workouts',schemaVersion:1,recordVersion:2,payload:[{id:'native'}]}:null}};
  await hydrateNativeDocuments();
  expect(localStorage.getItem('workoutsmart.web.workout-sessions.v1')).toContain('native');
});

test('updates neither browser cache when a native document batch fails',async()=>{
  localStorage.setItem('workoutsmart.web.nutrition.v1','{"old":true}');
  localStorage.setItem('workoutsmart.web.pantry.v1','{"old":true}');
  (window as Window&{__TAURI__?:unknown}).__TAURI__={core:{invoke:async()=>{throw new Error('rollback');}}};
  await expect(persistDocuments([
    {key:'nutrition',schemaVersion:2,payload:{foods:[],meals:[],metrics:[]}},
    {key:'pantry',schemaVersion:2,payload:{items:[],consumedKeys:[]}},
  ])).rejects.toThrow('rollback');
  expect(localStorage.getItem('workoutsmart.web.nutrition.v1')).toBe('{"old":true}');
  expect(localStorage.getItem('workoutsmart.web.pantry.v1')).toBe('{"old":true}');
});
