import MaterialIcon from '../../components/MaterialIcon';
import { FormEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  archiveAssistantThread, AssistantThread, cancelRemoteAssistant, confirmNativeProposal,
  createAssistantThread, deleteAssistantThread, isNativeAssistant, listAssistantThreads,
  listLlmProviders, LlmProvider, loadAssistantThread, NativeProposal, recordAssistantExchange,
  rejectNativeProposal, renameAssistantThread, selectLlmModel, startRemoteAssistantV2,
} from '../../desktop/assistant';
import { getProfile, ProfileInput, saveProfile } from '../../desktop/profile';
import { answerLocally, AssistantReply } from '../../domain/assistant';
import { Exercise } from '../../domain/schedule';
import { askWebAssistant, getWebAssistantProviders } from '../../account/storage';
import { aiKeyVersion, subscribeAiKeys } from '../../account/aiKeys';

interface Message { role:'user'|'assistant'; content:string; source?:string }

export default function AssistantPanel({profile,onProfileSaved,onClose,onOpenSettings,exerciseLibrary,onApplyPlan}:{profile:ProfileInput;onProfileSaved:(profile:ProfileInput)=>void;onClose:()=>void;onOpenSettings:()=>void;exerciseLibrary?:Exercise[];onApplyPlan?:(exerciseIds:string[])=>Promise<void>}){
  const native=isNativeAssistant(); const closeRef=useRef<HTMLButtonElement>(null); const [providers,setProviders]=useState<LlmProvider[]>([]); const [threads,setThreads]=useState<AssistantThread[]>([]); const [threadId,setThreadId]=useState('');
  const [providerId,setProviderId]=useState(''); const [modelId,setModelId]=useState(''); const [prompt,setPrompt]=useState(''); const [messages,setMessages]=useState<Message[]>([]);
  const [reply,setReply]=useState<AssistantReply>(); const [nativeProposal,setNativeProposal]=useState<NativeProposal>(); const [busy,setBusy]=useState(false); const [cancellationId,setCancellationId]=useState<string>(); const [error,setError]=useState(''); const [applied,setApplied]=useState(false);
  const [planDraft,setPlanDraft]=useState<string[]>([]);
  // Re-read providers when the user saves or removes a key in Settings.
  useSyncExternalStore(subscribeAiKeys,aiKeyVersion);
  const [webProviderId,setWebProviderId] = useState('');
  const webProviders = native ? [] : getWebAssistantProviders();
  const remoteWeb = webProviders.find(provider=>provider.id===webProviderId);
  const messagesRef = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const log = messagesRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  },[messages]);
  const available=useMemo(()=>providers.filter(provider=>provider.enabled&&provider.configured),[providers]);
  const selected=available.find(provider=>provider.id===providerId)??available.find(provider=>provider.isDefault)??available[0];
  useEffect(()=>{closeRef.current?.focus();const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')onClose();};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[onClose]);
  useEffect(()=>{if(!native)return;let active=true;Promise.all([listLlmProviders(),listAssistantThreads()]).then(async([items,existing])=>{if(!active)return;setProviders(items);const initial=items.find(item=>item.isDefault&&item.enabled&&item.configured)??items.find(item=>item.enabled&&item.configured);if(initial){setProviderId(initial.id);setModelId(initial.selectedModelId??'');}const detail=existing[0]?await loadAssistantThread(existing[0].id):await createAssistantThread();if(!active)return;setThreads(existing[0]?existing:[detail]);setThreadId(detail.id);setMessages(detail.messages.map(({role,content})=>({role,content})));}).catch((caught:Error)=>setError(caught.message));return()=>{active=false;};},[native]);
  useEffect(()=>{if(selected&&!selected.models.some(model=>model.modelId===modelId))setModelId(selected.selectedModelId??selected.models[0]?.modelId??'');},[selected,modelId]);
  async function refreshThreads(){if(native)setThreads(await listAssistantThreads());}
  async function openThread(id:string){if(!native)return;const detail=await loadAssistantThread(id);setThreadId(id);setMessages(detail.messages.map(({role,content})=>({role,content})));setNativeProposal(undefined);setReply(undefined);}
  async function newThread(){try{const detail=await createAssistantThread();await refreshThreads();setThreadId(detail.id);setMessages([]);setNativeProposal(undefined);setReply(undefined);}catch(caught){setError((caught as Error).message);}}
  async function renameThread(){const current=threads.find(thread=>thread.id===threadId);if(!current)return;const value=window.prompt('Tên thread',current.title);if(!value)return;try{await renameAssistantThread(threadId,value);await refreshThreads();}catch(caught){setError((caught as Error).message);}}
  async function removeThread(kind:'archive'|'delete'){if(!threadId||busy)return;if(kind==='delete'&&!window.confirm('Xóa vĩnh viễn thread này?'))return;try{if(kind==='archive')await archiveAssistantThread(threadId);else await deleteAssistantThread(threadId);const remaining=await listAssistantThreads();setThreads(remaining);if(remaining[0])await openThread(remaining[0].id);else await newThread();}catch(caught){setError((caught as Error).message);}}
  async function ask(event:FormEvent){event.preventDefault();const question=prompt.trim();if(!question||busy)return;setBusy(true);setPrompt('');setApplied(false);setError('');setReply(undefined);setNativeProposal(undefined);setMessages(current=>[...current,{role:'user',content:question}]);let activeThread=threadId;
    try {
      if (remoteWeb) {
        const response = await askWebAssistant(remoteWeb.id,question);
        setMessages(current=>[...current,{role:'assistant',content:response.text,source:remoteWeb.name}]);
        return;
      }
      if(native&&!activeThread){const created=await createAssistantThread();activeThread=created.id;setThreadId(activeThread);}if(!native||!selected){const next=answerLocally(question,profile);if(native){const detail=await recordAssistantExchange(activeThread,question,next.text);setMessages(detail.messages.map(({role,content})=>({role,content})));await refreshThreads();}else setMessages(current=>[...current,{role:'assistant',content:next.text}]);setReply(next);setNativeProposal(undefined);return;}
      const cancelId=crypto.randomUUID();setCancellationId(cancelId);setBusy(true);const response=await startRemoteAssistantV2(activeThread,question,cancelId,selected.id,modelId||selected.selectedModelId);const detail=await loadAssistantThread(activeThread);setMessages(detail.messages.map(({role,content})=>({role,content})));await refreshThreads();setNativeProposal(response.proposal);setReply(undefined);
    }catch(caught){setError((caught as Error).message);setPrompt(question);setMessages(current=>current.filter((message,index)=>index!==current.length-1||message.role!=='user'||message.content!==question));}finally{setBusy(false);setCancellationId(undefined);}}
  async function apply(){try{if(nativeProposal){await confirmNativeProposal(nativeProposal);const saved=await getProfile();if(saved)onProfileSaved(saved);}else if(reply?.proposal){const saved=await saveProfile({...profile,calorieStrategy:'custom',customCalorieAdjustment:reply.proposal.adjustment});onProfileSaved(saved);}setApplied(true);}catch(caught){setError((caught as Error).message);}}
  async function reject(){if(nativeProposal)await rejectNativeProposal(nativeProposal.id);setNativeProposal(undefined);setReply(undefined);}
  function draftLibraryPlan(){
    const candidates=(exerciseLibrary??[]).filter(item=>!item.archivedAt);
    const chosen=candidates.filter((item,index,array)=>array.findIndex(value=>value.muscleGroup===item.muscleGroup)===index).slice(0,4);
    if(!chosen.length){setError('Kho bài tập chưa có bài đang hoạt động để lên plan.');return;}
    setPlanDraft(chosen.map(item=>item.id));
    setMessages(current=>[...current,{role:'assistant',content:`Bản nháp từ Kho bài tập: ${chosen.map(item=>item.name).join(', ')}. Mỗi bài sẽ dùng mục tiêu mặc định theo kiểu đo của bài. Hãy xem trước và xác nhận trước khi thêm vào lịch.`}]);
  }
  async function applyPlan(){try{if(onApplyPlan)await onApplyPlan(planDraft);setPlanDraft([]);setApplied(true);}catch(caught){setError((caught as Error).message);}}
  const proposal=nativeProposal?{adjustment:nativeProposal.adjustmentKcal,before:nativeProposal.before,reason:nativeProposal.reason}:reply?.proposal;
  async function chooseModel(value:string){setModelId(value);if(selected&&native)try{await selectLlmModel(selected.id,value);setProviders(await listLlmProviders());}catch(caught){setError((caught as Error).message);}}
  return <aside className="assistant-panel" aria-label="Trợ lý AI" aria-live="polite">
    <header className="assistant-panel-header"><h2>WorkoutSmart AI</h2><div className="assistant-panel-tools"><button className="secondary" onClick={onOpenSettings}>Cài đặt</button><button ref={closeRef} className="secondary" aria-label="Đóng trợ lý" onClick={onClose}><MaterialIcon name="close"/></button></div></header>
    {native&&<div className="assistant-model-bar"><label>Thread<select aria-label="Chọn thread" value={threadId} onChange={event=>void openThread(event.target.value)}>{threads.map(thread=><option key={thread.id} value={thread.id}>{thread.title}</option>)}</select></label><div className="provider-actions"><button className="secondary" onClick={()=>void newThread()} aria-label="Tạo thread mới">＋</button><button className="secondary" onClick={renameThread} disabled={!threadId}>Đổi tên</button><button className="secondary" onClick={()=>void removeThread('archive')} disabled={!threadId||busy}>Lưu trữ</button><button className="danger" onClick={()=>void removeThread('delete')} disabled={!threadId||busy}>Xóa</button></div></div>}
    {native && <div className="assistant-model-bar"><label>Provider<select aria-label="Chọn LLM provider" value={selected?.id??''} onChange={e=>{setProviderId(e.target.value);const provider=available.find(item=>item.id===e.target.value);setModelId(provider?.selectedModelId??provider?.models[0]?.modelId??'');}}><option value="">Offline</option>{available.map(provider=><option value={provider.id} key={provider.id}>{provider.name}</option>)}</select></label><label>Model<select aria-label="Chọn LLM model" value={modelId} disabled={!selected} onChange={e=>void chooseModel(e.target.value)}>{selected?.models.map(model=><option value={model.modelId} key={model.modelId}>{model.displayName}</option>)}</select></label></div>}
    {webProviders.length > 0 && <div className="assistant-model-bar">
      <label>Chế độ trả lời<select value={remoteWeb?.id ?? ''} disabled={busy} aria-describedby="assistant-provider-note" onChange={event=>{setWebProviderId(event.target.value);setError('');}}>
        <option value="">Ngoại tuyến</option>
        {webProviders.map(provider=><option key={provider.id} value={provider.id}>{provider.name}</option>)}
      </select></label>
    </div>}
    <p className="assistant-privacy" id="assistant-provider-note">{remoteWeb
      ? `Khi bấm Gửi, câu hỏi này được gửi đến ${remoteWeb.name}.${remoteWeb.id === 'openrouter' ? ' OpenRouter chuyển tiếp đến dịch vụ chạy mô hình.' : ''}`
      : selected ? `${selected.name} · ${modelId}. Chỉ context giới hạn của thread sẽ rời thiết bị.`
      : native ? 'Đang dùng trợ lý ngoại tuyến. Bạn có thể thêm nhà cung cấp AI trong Cài đặt.'
      : webProviders.length ? 'Câu hỏi được xử lý trong ứng dụng.' : 'Đang dùng trợ lý ngoại tuyến. Dịch vụ AI từ xa chưa được cấu hình.'}</p>
    {error&&<p role="alert" className="error">{error}</p>}
    <div ref={messagesRef} className="assistant-panel-messages" role="log" aria-label="Tin nhắn trợ lý">{messages.length===0&&<div className="assistant-empty"><strong>Tôi có thể giúp gì?</strong><p>Hỏi về lịch tập, dinh dưỡng hoặc mục tiêu. Mọi thay đổi đều cần bạn xác nhận.</p><button type="button" className="secondary" disabled={!exerciseLibrary?.length} onClick={draftLibraryPlan}>Đọc Kho bài tập và lên plan</button></div>}{messages.map((message,index)=><article className={`message ${message.role}`} key={`${message.role}-${index}`}><strong>{message.role==='user'?'Bạn':message.source ?? 'Trợ lý'}</strong><p>{message.content}</p></article>)}</div>
    {planDraft.length>0&&!applied&&<section className="proposal assistant-panel-proposal"><h3>Plan đề xuất từ Kho bài tập</h3><p>{planDraft.map(id=>exerciseLibrary?.find(item=>item.id===id)?.name).filter(Boolean).join(' · ')}</p><p className="muted">Chưa ghi vào lịch. Bạn có thể xác nhận để thêm vào ngày hiện tại.</p><div className="assistant-proposal-actions"><button className="primary" onClick={applyPlan}>Xác nhận thêm vào lịch</button><button className="secondary" onClick={()=>setPlanDraft([])}>Bỏ bản nháp</button></div></section>}
    {proposal&&!applied&&<section className="proposal assistant-panel-proposal"><h3>Xem trước thay đổi</h3><p>Hiện tại: {proposal.before??'chưa đặt'} kcal</p><p>Đề xuất: <strong>{proposal.adjustment>0?'+':''}{proposal.adjustment} kcal/ngày</strong></p><p>{proposal.reason}</p><div className="assistant-proposal-actions"><button className="primary" onClick={apply}>Xác nhận áp dụng</button><button className="secondary" onClick={reject}>Từ chối</button></div></section>}{applied&&<p className="success">Đã áp dụng sau xác nhận.</p>}
    <form className="assistant-panel-composer" onSubmit={ask}><textarea aria-label="Tin nhắn cho trợ lý" value={prompt} disabled={busy} onChange={e=>setPrompt(e.target.value)} maxLength={4000} placeholder="Hỏi WorkoutSmart…"/><div><button className="primary" disabled={busy||!prompt.trim()}>{busy?'Đang hỏi…':'Gửi'}</button>{busy&&cancellationId&&<button type="button" className="secondary" onClick={()=>cancelRemoteAssistant(cancellationId)}>Hủy</button>}</div></form>
  </aside>;
}
