import { FormEvent, useMemo, useState } from 'react';
import { archiveCustomExercise, attachExerciseMedia, createCustomExercise, ExerciseInput, filterExercises, ScheduleState, updateCustomExercise } from '../../domain/schedule';
import { isNativeExerciseMedia, pickAndImportExerciseMedia } from '../../desktop/exerciseMedia';
import ExerciseCsvImport from './ExerciseCsvImport';

const empty:ExerciseInput={name:'',muscleGroup:'',equipment:'',measureType:'reps'};

export default function ExerciseLibrary({state,onChange}:{state:ScheduleState;onChange:(next:ScheduleState)=>Promise<void>}){
  const [filter,setFilter]=useState({query:'',muscleGroup:'',equipment:'',measureType:''});
  const [draft,setDraft]=useState<ExerciseInput>(empty);
  const [editingId,setEditingId]=useState('');
  const [error,setError]=useState('');
  const groups=useMemo(()=>[...new Set(state.library.filter(item=>!item.archivedAt).map(item=>item.muscleGroup))].sort(),[state.library]);
  const equipment=useMemo(()=>[...new Set(state.library.filter(item=>!item.archivedAt).map(item=>item.equipment))].sort(),[state.library]);
  const visible=useMemo(()=>filterExercises(state.library,{query:filter.query,muscleGroup:filter.muscleGroup||undefined,equipment:filter.equipment||undefined,measureType:(filter.measureType||undefined) as 'reps'|'duration'|undefined}),[state.library,filter]);
  async function submit(event:FormEvent){event.preventDefault();setError('');try{const next=editingId?updateCustomExercise(state,editingId,draft):createCustomExercise(state,draft);await onChange(next);setDraft(empty);setEditingId('');}catch(error){setError(String((error as Error).message??error));}}
  function edit(id:string){const exercise=state.library.find(item=>item.id===id);if(!exercise)return;setEditingId(id);setDraft({name:exercise.name,muscleGroup:exercise.muscleGroup,equipment:exercise.equipment,measureType:exercise.measureType});}
  async function archive(id:string){setError('');try{await onChange(archiveCustomExercise(state,id));if(editingId===id){setEditingId('');setDraft(empty);}}catch(error){setError(String((error as Error).message??error));}}
  async function addMedia(id:string){setError('');try{const asset=await pickAndImportExerciseMedia();if(asset)await onChange(attachExerciseMedia(state,id,asset.id));}catch(error){setError(String((error as Error).message??error));}}
  return <><header><p className="eyebrow">THƯ VIỆN LOCAL</p><h1>Kho bài tập</h1></header>
    {error&&<p role="alert" className="error">{error}</p>}
    <ExerciseCsvImport state={state} onChange={onChange}/>
    <section className="panel"><h2>{editingId?'Sửa bài tập tùy chỉnh':'Tạo bài tập tùy chỉnh'}</h2><form onSubmit={submit}>
      <label>Tên bài tập<input required maxLength={120} value={draft.name} onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
      <div className="grid"><label>Nhóm cơ<input required maxLength={80} value={draft.muscleGroup} onChange={event=>setDraft({...draft,muscleGroup:event.target.value})}/></label><label>Dụng cụ<input required maxLength={80} value={draft.equipment} onChange={event=>setDraft({...draft,equipment:event.target.value})}/></label></div>
      <label>Kiểu đo<select value={draft.measureType} onChange={event=>setDraft({...draft,measureType:event.target.value as ExerciseInput['measureType']})}><option value="reps">Số lần</option><option value="duration">Thời lượng</option></select></label>
      <button className="primary">{editingId?'Lưu bài tập':'Tạo bài tập'}</button>{editingId&&<button type="button" className="secondary" onClick={()=>{setEditingId('');setDraft(empty)}}>Hủy sửa</button>}
    </form></section>
    <section className="panel exercise-library-filters"><h2>Bộ lọc</h2><input className="search" aria-label="Tìm bài tập trong kho" placeholder="Tìm theo tên, nhóm cơ hoặc dụng cụ" value={filter.query} onChange={event=>setFilter({...filter,query:event.target.value})}/><div className="grid exercise-library-fields">
      <label>Nhóm cơ<select value={filter.muscleGroup} onChange={event=>setFilter({...filter,muscleGroup:event.target.value})}><option value="">Tất cả</option>{groups.map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Dụng cụ<select value={filter.equipment} onChange={event=>setFilter({...filter,equipment:event.target.value})}><option value="">Tất cả</option>{equipment.map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Kiểu đo<select value={filter.measureType} onChange={event=>setFilter({...filter,measureType:event.target.value})}><option value="">Tất cả</option><option value="reps">Số lần</option><option value="duration">Thời lượng</option></select></label>
    </div></section>
    <div className="library-grid" role="list">{visible.map(exercise=><article className="exercise-card" role="listitem" key={exercise.id}><span className="tag">{exercise.muscleGroup}</span><h3>{exercise.name}</h3><p>{exercise.equipment}</p><small>{exercise.measureType==='reps'?'Theo số lần':'Theo thời gian'} · {exercise.source==='custom'?'Tùy chỉnh':'Hệ thống'}{exercise.mediaId?' · Có media':''}</small>{exercise.source==='custom'&&<div className="campaign-actions"><button className="secondary" onClick={()=>edit(exercise.id)}>Sửa {exercise.name}</button>{isNativeExerciseMedia()&&<button className="secondary" onClick={()=>addMedia(exercise.id)}>Chọn media {exercise.name}</button>}<button className="secondary" onClick={()=>archive(exercise.id)}>Lưu trữ {exercise.name}</button></div>}</article>)}</div>
  </>;
}
