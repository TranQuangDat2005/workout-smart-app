export interface ExerciseMediaAsset { id:string; mimeType:string; byteSize:number }
type TauriWindow=Window&{__TAURI__?:{core?:{invoke<T>(command:string,args?:unknown):Promise<T>}}};
function invoke<T>(command:string,args?:unknown):Promise<T>{const native=(window as TauriWindow).__TAURI__?.core?.invoke<T>;if(!native)return Promise.reject(new Error('Media local chỉ khả dụng trong ứng dụng desktop'));return native(command,args)}
export function isNativeExerciseMedia():boolean{return Boolean((window as TauriWindow).__TAURI__?.core?.invoke)}
export function pickAndImportExerciseMedia():Promise<ExerciseMediaAsset|null>{return invoke('pick_and_import_exercise_media')}
