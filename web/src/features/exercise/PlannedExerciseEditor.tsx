import MaterialIcon from '../../components/MaterialIcon';
import { useEffect, useState } from 'react';
import { Exercise, PlannedExercise } from '../../domain/schedule';

export default function PlannedExerciseEditor({item,exercise,index,onSave,onMove}:{item:PlannedExercise;exercise:Exercise;index:number;onSave:(value:{sets:number;reps?:number;durationSeconds?:number;restSeconds:number})=>void;onMove:(direction:-1|1)=>void}){
  const [sets,setSets]=useState(item.sets);
  const [target,setTarget]=useState(item.reps??item.durationSeconds??1);
  const [rest,setRest]=useState(item.restSeconds);
  useEffect(()=>{setSets(item.sets);setTarget(item.reps??item.durationSeconds??1);setRest(item.restSeconds)},[item]);
  return <div role="listitem" className="compact-exercise"><strong>{exercise.name}</strong><div className="grid"><label>Hiệp<input aria-label={`Hiệp ${exercise.name}`} type="number" min={1} max={100} value={sets} onChange={event=>setSets(Number(event.target.value))}/></label><label>{exercise.measureType==='reps'?'Số lần':'Giây'}<input aria-label={`Target ${exercise.name}`} type="number" min={1} value={target} onChange={event=>setTarget(Number(event.target.value))}/></label><label>Nghỉ (giây)<input aria-label={`Nghỉ ${exercise.name}`} type="number" min={0} max={3600} value={rest} onChange={event=>setRest(Number(event.target.value))}/></label></div><div className="campaign-actions"><button className="secondary" onClick={()=>onSave({sets,restSeconds:rest,...(exercise.measureType==='reps'?{reps:target}:{durationSeconds:target})})}>Lưu target {exercise.name}</button><button className="secondary" aria-label={`Đưa ${exercise.name} lên`} disabled={index===0} onClick={()=>onMove(-1)}><MaterialIcon name="arrow_upward"/></button><button className="secondary" aria-label={`Đưa ${exercise.name} xuống`} onClick={()=>onMove(1)}><MaterialIcon name="arrow_downward"/></button></div></div>;
}
