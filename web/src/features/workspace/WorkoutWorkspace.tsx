import TrainingWeeks from './TrainingWeeks';
import PaceArt from '../../components/PaceArt';
import ValidatedForm from '../../components/ValidatedForm';
import { FormEvent, useEffect, useState } from 'react';
import { ProfileInput } from '../../desktop/profile';
import { loadSchedule, saveSchedule } from '../../desktop/scheduleStore';
import { addExerciseToDay, cancelCampaign, createCampaign, endCampaignEarly, localDate, pauseCampaign, removePlannedExercise, reorderCampaign, reorderPlannedExercise, resolveDay, resumeCampaign, rolloverCampaigns, ScheduleState, setRestException, updatePlannedExercise } from '../../domain/schedule';
import { startSession, trainingVolume, WorkoutSession } from '../../domain/workout';
import { activeSession, loadSessions, saveSession } from '../../desktop/workoutStore';
import WorkoutSessionView from '../workout/WorkoutSessionView';
import AssistantPanel from '../assistant/AssistantPanel';
import StatisticsWorkspace from '../statistics/StatisticsWorkspace';
import WorkoutStatistics from '../statistics/WorkoutStatistics';
import SyncSettings from '../settings/SyncSettings';
import LlmProviderSettings from '../settings/LlmProviderSettings';
import MuscleBrowser from '../exercise/MuscleBrowser';
import ExerciseLibrary from '../exercise/ExerciseLibrary';
import ExerciseCsvImport from '../exercise/ExerciseCsvImport';
import PlannedExerciseEditor from '../exercise/PlannedExerciseEditor';
import ExercisePickerModal from '../exercise/ExercisePickerModal';
import WorkspaceChrome, { WorkspaceView } from './WorkspaceChrome';
import FoodReferenceWorkspace from '../nutrition025/FoodReferenceWorkspace';
import PantryInventoryWorkspace from '../nutrition025/PantryInventoryWorkspace';
import DailyMealWorkspace from '../nutrition025/DailyMealWorkspace';
import MaterialIcon from '../../components/MaterialIcon';

type View=WorkspaceView;
const campaignStatusLabel={draft:'Bản nháp',queued:'Đang chờ',active:'Đang chạy',paused:'Tạm dừng',completed:'Hoàn tất',cancelled:'Đã hủy'};
const sourceLabel={exception:'Ngoại lệ ngày',campaign:'Campaign',default:'Lịch tuần mặc định'};

export default function WorkoutWorkspace({profile,onEditProfile,onProfileSaved}:{profile:ProfileInput;onEditProfile:()=>void;onProfileSaved:(p:ProfileInput)=>void}) {
  const today=localDate();
  const [view,setView]=useState<View>('home');
  const [state,setState]=useState<ScheduleState>(loadSchedule);
  const [savingCampaign,setSavingCampaign]=useState(false);
  const [campaignName,setCampaignName]=useState('');
  const [campaignStart,setCampaignStart]=useState(today);
  const [campaignWeeks,setCampaignWeeks]=useState('4');
  const [libraryMuscle,setLibraryMuscle]=useState('');
  const [showWeeks,setShowWeeks]=useState(false);
  const [scheduleDay,setScheduleDay]=useState(new Date().getDay());
  const [session,setSession]=useState<WorkoutSession|undefined>(()=>activeSession());
  const [persistenceError,setPersistenceError]=useState('');
  const [chatOpen,setChatOpen]=useState(false);
  const [nutritionVersion,refreshNutrition]=useState(0);
  const [pickerDay,setPickerDay]=useState<number | null>(null);
  async function applyAssistantPlan(exerciseIds:string[]){
    const dayNumber=new Date().getDay();
    const next=exerciseIds.reduce((current,id)=>addExerciseToDay(current,dayNumber,id),state);
    await commitSchedule(next);
  }
  useEffect(()=>{const next=rolloverCampaigns(state,today);if(next!==state){saveSchedule(next).then(()=>setState(next)).catch(error=>setPersistenceError(String(error.message??error)));}},[state,today]);
  const resolved=resolveDay(state,today);
  const canStartWorkout = resolved.exercises.length > 0 || session?.status === 'active';
  async function commitSchedule(next:ScheduleState) {
    await saveSchedule(next);
    setState(next);
    setPersistenceError('');
  }
  const update=async(next:ScheduleState)=>{
    try{await commitSchedule(next);}
    catch(error){setPersistenceError(String((error as Error).message??error));}
  };
  const exerciseName=(id:string)=>state.library.find(e=>e.id===id)?.name ?? 'Bài tập không xác định';
  async function submitCampaign(event:FormEvent) {
    event.preventDefault();
    if(savingCampaign)return; setSavingCampaign(true);
    try {
      const next = createCampaign(state,campaignName,campaignStart,Number(campaignWeeks));
      await commitSchedule(rolloverCampaigns(next,today));
      setCampaignName('');
    } catch(error) { setPersistenceError((error as Error).message); }finally{setSavingCampaign(false)}
  }
  async function begin(){if(session?.status==='active'){setView('workout');return}const next=startSession(resolved);try{await saveSession(next);setSession(next);setPersistenceError('');setView('workout');}catch(error){setPersistenceError(String((error as Error).message??error));}}
  const workout = view==='workout' && session ? (
    <div className="workout-assistant-content">
      <WorkoutSessionView initial={session} library={state.library}
        onSaved={setSession} onBack={()=>setView('home')} onFinish={next=>{setSession(next);setView('history')}}
        assistantOpen={chatOpen} onToggleAssistant={()=>setChatOpen(open=>!open)}/>
    </div>
  ) : undefined;
  return <WorkspaceChrome dayActions={<>
            <button type="button" className="nav-item" onClick={()=>{setShowWeeks(false);setView('schedule')}}><MaterialIcon name="calendar_month"/>Chỉnh lịch tuần</button>
            <button type="button" className="nav-item" onClick={()=>{if(confirm('Đặt hôm nay là ngày nghỉ?'))void update(setRestException(state,today))}}><MaterialIcon name="event_busy"/>Đặt hôm nay là ngày nghỉ</button>
          </>} workout={workout} view={view==='workout'?'home':view} profileName={profile.displayName} assistantOpen={chatOpen} onViewChange={next=>{setLibraryMuscle('');setView(next);}} onToggleAssistant={()=>setChatOpen(open=>!open)} onEditProfile={onEditProfile} assistant={<>{chatOpen&&<button className="assistant-panel-backdrop" aria-label="Đóng trợ lý" onClick={()=>setChatOpen(false)}/>}<AssistantPanel onBatchScheduleSaved={setState} schedule={state} onScheduleSaved={commitSchedule} onNutritionSaved={()=>refreshNutrition(v=>v+1)} open={chatOpen} day={resolved} profile={profile} exerciseLibrary={state.library} onApplyPlan={applyAssistantPlan} onProfileSaved={onProfileSaved} onClose={()=>setChatOpen(false)} onOpenSettings={()=>{setView('settings');setChatOpen(false);}}/></>}>
        {pickerDay!==null&&<ExercisePickerModal open dayTitle={state.defaultWeek.days.find(day=>day.weekday===pickerDay)?.title??''} state={state} onClose={()=>setPickerDay(null)} onSelect={async exerciseId=>{await commitSchedule(addExerciseToDay(state,pickerDay,exerciseId));setPickerDay(null)}} onCreateAndSelect={async (next,exerciseId)=>{await commitSchedule(addExerciseToDay(next,pickerDay,exerciseId));setPickerDay(null)}}/>}
      {persistenceError&&<p role="alert" className="error">{persistenceError}</p>}
      {view==='home' && <div className="today-workspace">
        <section className="today-hero" aria-labelledby="today-workout-title">
          <PaceArt/>
          <div>
            <p className="eyebrow">Buổi tập hôm nay</p>
            <h2 id="today-workout-title">{resolved.title}</h2>
            <p className="today-date"><MaterialIcon name="calendar_month"/><time dateTime={today}>{new Intl.DateTimeFormat('vi-VN',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(today+'T12:00:00'))}</time></p>
            <button type="button" className="primary button-with-icon" onClick={canStartWorkout ? begin : resolved.source==='default' ? () => setPickerDay(new Date().getDay()) : () => setView('schedule')}>
              <MaterialIcon name={canStartWorkout ? 'play_arrow' : 'calendar_month'}/>
              {canStartWorkout ? (session?.status === 'active' ? 'Tiếp tục buổi tập' : 'Bắt đầu tập') : resolved.source==='default' ? 'Thêm bài tập' : 'Lên lịch tập'}
            </button>
          </div>
          <dl className="today-plan">
            <div><dt>Nguồn lịch</dt><dd>{sourceLabel[resolved.source]}{resolved.campaignName?` · ${resolved.campaignName}`:''}</dd></div>
            <div><dt>Tổng hiệp</dt><dd>{resolved.exercises.reduce((sum,ex)=>sum+ex.sets,0)}</dd></div>
            <div><dt>Bài tập</dt><dd className="today-count">{resolved.exercises.length}</dd></div>
          </dl>
        </section>
        <nav className="home-week" aria-label="Mở lịch tuần mặc định">
          {[...state.defaultWeek.days].sort((a,b)=>(a.weekday+6)%7-(b.weekday+6)%7).map(({weekday,title,exercises})=>{
            const date=new Date(today+'T12:00:00');
            date.setDate(date.getDate()-(date.getDay()+6)%7+(weekday+6)%7);
            return <button type="button" key={weekday} onClick={()=>{setShowWeeks(false);setScheduleDay(weekday);setView('schedule')}}
              aria-description={title+' · '+date.toLocaleDateString('vi-VN')+' · '+exercises.length+' bài'}
              aria-current={localDate(date)===today?'date':undefined}>
              <span>{weekday===0?'CN':'T'+(weekday+1)}</span><strong>{date.getDate()}</strong>
              <i data-planned={exercises.length>0} aria-hidden="true"/>
            </button>
          })}
        </nav>
          <section className="panel today-exercises" aria-labelledby="today-exercises-title">
            <div className="exercise-heading"><h2 id="today-exercises-title"><MaterialIcon name="fitness_center"/> Danh sách bài tập</h2>
 {resolved.exercises.length>0 && resolved.source==='default' && session?.status!=='active' && <button type="button" className="inline-add" title="Thêm vào lịch tuần mặc định" onClick={()=>setPickerDay(new Date().getDay())}><MaterialIcon name="add"/>Thêm bài</button>}</div>
            {resolved.exercises.length ? <ol className="exercise-list">{resolved.exercises.map((item,index)=><li key={`${item.exerciseId}-${index}`}><strong>{exerciseName(item.exerciseId)}</strong><span>{item.sets} hiệp · {item.reps?`${item.reps} lần`:`${item.durationSeconds} giây`} · nghỉ {item.restSeconds}s</span></li>)}</ol>:<p className="empty">Hôm nay chưa có bài tập.{resolved.source==='default' && <small>Thêm bài từ kho hoặc tạo bài đầu tiên.</small>}</p>}
          </section>
      </div>}
      {view==='schedule' && <>
        <nav className="plan-switch" aria-label="Kế hoạch">
          <button type="button" aria-pressed={!showWeeks} onClick={()=>setShowWeeks(false)}>Lịch tuần</button>
          <button type="button" aria-pressed={showWeeks} onClick={()=>setShowWeeks(true)}>Lộ trình</button>
        </nav>
        {showWeeks ? <TrainingWeeks state={state} today={today}/> : <><header><p className="eyebrow">KẾ HOẠCH</p><h1>Lịch tuần mặc định</h1><p className="muted">Chọn ngày để sửa lịch lặp lại mỗi tuần.</p></header>

        <nav className="schedule-day-tabs" aria-label="Chọn ngày tập">{[...state.defaultWeek.days].sort((a,b)=>(a.weekday+6)%7-(b.weekday+6)%7).map(day=><button type="button" key={day.weekday} className={scheduleDay===day.weekday?'active':''} aria-pressed={scheduleDay===day.weekday} aria-current={day.weekday===new Date().getDay()?'date':undefined} aria-description={day.title} onClick={()=>setScheduleDay(day.weekday)}><span className="day-long">{day.title}</span><span className="day-short">{day.weekday===0?'CN':'T'+(day.weekday+1)}</span><i data-planned={day.exercises.length>0}/>{day.weekday===new Date().getDay()&&<small>Hôm nay</small>}</button>)}</nav>
        <div className="week-grid">{state.defaultWeek.days.filter(day=>day.weekday===scheduleDay).map(day=><article className="day-card schedule-day-card" key={day.weekday}><div className="schedule-day-heading"><div><p className="eyebrow">LỊCH TẬP</p><h2>{day.title}</h2></div><span>{day.exercises.length} bài</span></div><div role="list">{day.exercises.map((item,index)=>{const exercise=state.library.find(value=>value.id===item.exerciseId);return exercise?<PlannedExerciseEditor key={`${item.exerciseId}-${index}`} item={item} exercise={exercise} index={index} onSave={value=>update(updatePlannedExercise(state,day.weekday,index,value))} onRemove={()=>update(removePlannedExercise(state,day.weekday,index))} onMove={direction=>update(reorderPlannedExercise(state,day.weekday,index,direction))}/>:null})}</div><button type="button" className="schedule-add-exercise" onClick={()=>setPickerDay(day.weekday)}><MaterialIcon name="add"/>Thêm bài tập từ kho</button></article>)}</div>

        </>}<ExerciseCsvImport state={state} onChange={commitSchedule} weekly/><section className="panel campaign-panel"><details className="more-options"><summary>Lên chiến dịch tập luyện</summary><ValidatedForm className="campaign-form" onSubmit={submitCampaign}><label>Tên chiến dịch<input required maxLength={120} aria-label="Tên chiến dịch" placeholder="Ví dụ: Tăng sức bền" value={campaignName} onChange={e=>setCampaignName(e.target.value)}/></label><label>Ngày bắt đầu<input aria-label="Ngày bắt đầu Campaign" type="date" required value={campaignStart} onChange={e=>setCampaignStart(e.target.value)}/></label><label>Số tuần<input aria-label="Số tuần Campaign" type="number" required min="1" max="52" value={campaignWeeks} onChange={e=>setCampaignWeeks(e.target.value)}/></label><button disabled={savingCampaign} className="primary">Thêm vào hàng đợi</button></ValidatedForm></details>{state.campaigns.length?<ol className="campaign-list">{state.campaigns.map(c=><li key={c.id}><strong>{c.name}</strong><span>{c.durationWeeks} tuần · {campaignStatusLabel[c.status]} · bắt đầu sớm nhất {c.startOn}{c.plannedEndOn?` · đến ${c.plannedEndOn}`:''}{c.completeAfterOn?` · kết thúc sau ${c.completeAfterOn}`:''}{c.cancelAfterOn?` · hủy sau ${c.cancelAfterOn}`:''}</span><div className="campaign-actions">{c.status==='queued'&&<><button className="secondary" aria-label={`Đưa ${c.name} lên`} onClick={()=>update(reorderCampaign(state,c.id,-1,state.campaignQueueVersion))}><MaterialIcon name="arrow_upward"/></button><button className="secondary" aria-label={`Đưa ${c.name} xuống`} onClick={()=>update(reorderCampaign(state,c.id,1,state.campaignQueueVersion))}><MaterialIcon name="arrow_downward"/></button></>}{c.status==='active'&&<><button className="secondary" onClick={()=>update(pauseCampaign(state,c.id,today))}>Tạm dừng</button><button className="secondary" onClick={()=>update(endCampaignEarly(state,c.id,today))}>Kết thúc sớm</button></>}{c.status==='paused'&&<button className="secondary" onClick={()=>update(resumeCampaign(state,c.id,today))}>Tiếp tục</button>}{['queued','active','paused'].includes(c.status)&&<button className="secondary" aria-label={`Hủy ${c.name}`} onClick={()=>update(cancelCampaign(state,c.id,today))}>Hủy</button>}</div></li>)}</ol>:null}</section></>}
      {view==='muscles' && <MuscleBrowser state={state} onOpen={group=>{setLibraryMuscle(group);setView('library');}}/>}
      {view==='library' && <ExerciseLibrary initialMuscle={libraryMuscle} state={state} onChange={commitSchedule}/>}
      {view==='history' && <><header><p className="eyebrow">TIẾN TRÌNH</p><h1>Lịch sử buổi tập</h1></header><WorkoutHistory sessions={loadSessions()} exerciseName={exerciseName} onBack={()=>setView('home')}/></>}
      {view==='workout-stats' && <WorkoutStatistics exerciseName={exerciseName}/>}
      {view==='nutrition' && <DailyMealWorkspace nutritionVersion={nutritionVersion} profile={profile} onNavigate={setView} onProfileSaved={onProfileSaved}/>}
      {view==='food-reference' && <FoodReferenceWorkspace/>} 
      {view==='pantry' && <PantryInventoryWorkspace onNavigate={setView}/>} 
      {view==='statistics' && <StatisticsWorkspace/>}
      {view==='settings' && <><LlmProviderSettings onOpenAssistant={()=>setChatOpen(true)}/><SyncSettings/></>}
  </WorkspaceChrome>;
}


function WorkoutHistory({sessions,exerciseName,onBack}:{
  sessions:ReturnType<typeof loadSessions>;
  exerciseName:(id:string)=>string;
  onBack:()=>void;
}) {
  const completed = sessions.filter(session=>session.status==='completed')
    .sort((first,second)=>second.startedAt.localeCompare(first.startedAt));
  if (!completed.length) return <section className="empty-state">
    <p>Chưa có buổi tập hoàn tất.</p>
    <button type="button" className="secondary" onClick={onBack}>Về Hôm nay</button>
  </section>;
  return <div className="history-list">
    {completed.map(session => <article className="panel" key={session.id}>
      <h2>{session.title}</h2>
      <p>{new Date(session.startedAt).toLocaleString('vi-VN')}</p>
      <p>{session.sets.length} hiệp · Tổng khối lượng {trainingVolume(session).toFixed(1)} kg</p>
      <ol>{session.sets.map(set=>{
        const originalId = session.substitutions?.find(item=>item.replacement.exerciseId===set.exerciseId)?.originalExerciseId;
        const result = set.reps !== undefined ? `${set.reps} lần` : `${set.durationSeconds} giây`;
        return <li key={`${set.exerciseId}-${set.setNumber}`}>
          <strong>{exerciseName(set.exerciseId)}</strong>{originalId ? ` (thay cho ${exerciseName(originalId)})` : ''} · hiệp {set.setNumber}: {result} · {set.weightKg} kg
          {set.rpe !== undefined && ` · RPE ${set.rpe}`}
          {set.rir !== undefined && ` · RIR ${set.rir}`}
          {set.painScore !== undefined && ` · đau ${set.painScore}`}
        </li>;
      })}</ol>
    </article>)}
  </div>;
}
