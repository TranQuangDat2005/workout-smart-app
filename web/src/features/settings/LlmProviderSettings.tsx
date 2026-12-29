import ValidatedForm from '../../components/ValidatedForm';
import {bridge} from '../../account/replica';
import {askDirect} from '../../account/directAI';
import { managedAI, getAccountEmail, getWebAssistant, WebAssistantProvider } from '../../account/storage';
import { hasTemporaryKey, readAiKey, removeAiKey, saveAiKey } from '../../account/aiKeys';
import './web-ai-settings.css';
import MaterialIcon from '../../components/MaterialIcon';
import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteLlmCredential, deleteLlmProvider, discoverLlmModels, isNativeAssistant, listLlmProviders,
  LlmProvider, ProviderKind, saveLlmProvider, SaveLlmProviderInput, setLlmCredential, testLlmProvider,
} from '../../desktop/assistant';

interface ProviderPreset { name:string; baseUrl:string; model:string; credentialRequired:boolean; description:string }

const catalog:Record<ProviderKind,ProviderPreset>={
  openai:{name:'OpenAI',baseUrl:'https://api.openai.com/v1',model:'gpt-5-mini',credentialRequired:true,description:'Sử dụng API key từ OpenAI Platform.'},
  anthropic:{name:'Anthropic',baseUrl:'https://api.anthropic.com/v1',model:'claude-sonnet-4-5',credentialRequired:true,description:'Sử dụng API key từ Anthropic Console.'},
  gemini:{name:'Google AI',baseUrl:'https://generativelanguage.googleapis.com/v1beta',model:'gemini-2.5-flash',credentialRequired:true,description:'Kết nối trực tiếp với Gemini API.'},
  openrouter:{name:'OpenRouter',baseUrl:'https://openrouter.ai/api/v1',model:'openai/gpt-5-mini',credentialRequired:true,description:'Truy cập nhiều model qua một gateway.'},
  ollama:{name:'Ollama',baseUrl:'http://127.0.0.1:11434/v1',model:'llama3.2',credentialRequired:false,description:'Chạy model cục bộ trên thiết bị này.'},
  openai_compatible:{name:'OpenAI Compatible',baseUrl:'https://example.com/v1',model:'model-id',credentialRequired:true,description:'Kết nối endpoint tương thích OpenAI.'},
};

function createDraft(kind:ProviderKind='openai',provider?:LlmProvider):SaveLlmProviderInput{
  const preset=catalog[kind];
  if(!provider)return {kind,name:preset.name,baseUrl:preset.baseUrl,modelId:preset.model,enabled:true,isDefault:false,credentialRequired:preset.credentialRequired,customHeaders:{}};
  return {id:provider.id,kind:provider.kind,name:provider.name,baseUrl:provider.baseUrl,enabled:provider.enabled,isDefault:provider.isDefault,credentialRequired:provider.credentialRequired,customHeaders:provider.customHeaders,modelId:provider.selectedModelId??provider.models[0]?.modelId??'',modelDisplayName:provider.models.find(model=>model.isDefault)?.displayName};
}

function ProviderGlyph({kind}:{kind:ProviderKind}){
  const mark={openai:'O',anthropic:'A',gemini:'G',openrouter:'R',ollama:'L',openai_compatible:'C'}[kind];
  return <span className="llm-provider-glyph" aria-hidden="true">{mark}</span>;
}

function validateDraft(input:SaveLlmProviderInput):string|undefined{
  if(!input.name.trim())return 'Tên provider không được để trống.';
  if(!input.modelId.trim())return 'Model ID không được để trống.';
  try{const url=new URL(input.baseUrl);if(url.username||url.password||url.search||url.hash)return 'Không nhập tài khoản, khóa hoặc tham số trong URL.';if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))return 'Dùng HTTPS cho máy chủ ngoài thiết bị.';}catch{return 'Base URL không hợp lệ.';}
  return undefined;
}

export default function LlmProviderSettings({onChanged,onOpenAssistant}:{onChanged?:()=>void;onOpenAssistant?:()=>void}){
  const native=isNativeAssistant();
  const [providers,setProviders]=useState<LlmProvider[]>([]);
  const [editing,setEditing]=useState<SaveLlmProviderInput>();
  const [apiKey,setApiKey]=useState('');
  const [inlineKeys,setInlineKeys]=useState<Record<string,string>>({});
  const [addOpen,setAddOpen]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const selected=useMemo(()=>editing?.id?providers.find(provider=>provider.id===editing.id):undefined,[editing,providers]);
  const reload=useCallback(async()=>{if(!native)return;try{setProviders(await listLlmProviders());}catch(caught){setError((caught as Error).message);}},[native]);

  useEffect(()=>{void reload();},[reload]);
  useEffect(()=>{const close=(event:globalThis.KeyboardEvent)=>{if(event.key==='Escape')setAddOpen(false);};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[]);

  function clearMessages(){setError('');setNotice('');}
  async function runAction(run:()=>Promise<unknown>,message:string){setBusy(true);clearMessages();try{await run();await reload();setNotice(message);onChanged?.();return true;}catch(caught){setError((caught as Error).message);return false;}finally{setBusy(false);}}
  async function saveInlineKey(provider:LlmProvider){const key=inlineKeys[provider.id]?.trim()??'';if(!/^[\x21-\x7e]{8,512}$/.test(key)){setError('Khóa API cần 8–512 ký tự và không chứa khoảng trắng.');return;}try{await runAction(()=>setLlmCredential(provider.id,key),`Đã lưu API key cho ${provider.name}.`);}finally{setInlineKeys(current=>({...current,[provider.id]:''}));}}
  function confirmInlineKey(event:KeyboardEvent<HTMLInputElement>,provider:LlmProvider){if(event.key==='Enter'){event.preventDefault();void saveInlineKey(provider);}}
  function saveWebKey(service:WebAssistantProvider){
    try{saveAiKey(getAccountEmail(),service.id,inlineKeys[service.id]?.trim()??'');}
    catch(caught){setError((caught as Error).message);return;}
    finally{setInlineKeys(current=>({...current,[service.id]:''}));}
    setError('');setNotice(bridge?`Đã bật ${service.name} cho phiên này.`:`Đã lưu khóa của bạn cho ${service.name} trên trình duyệt này.`);
  }
  function clearWebKey(service:WebAssistantProvider){removeAiKey(getAccountEmail(),service.id);setError('');setNotice(`Đã xóa khóa của bạn cho ${service.name}.`);}

  async function saveProvider(event:FormEvent){
    event.preventDefault();if(!editing)return;const validation=validateDraft(editing);if(validation){setError(validation);return;}
    setBusy(true);clearMessages();
    try{const saved=await saveLlmProvider({...editing,name:editing.name.trim(),baseUrl:editing.baseUrl.trim(),modelId:editing.modelId.trim()});if(apiKey.trim())await setLlmCredential(saved.id,apiKey.trim());setEditing(undefined);await reload();setNotice(`Đã lưu provider ${saved.name}.`);onChanged?.();}
    catch(caught){setError((caught as Error).message);}finally{setBusy(false);setApiKey('');}
  }

  function openNew(kind:ProviderKind){setEditing(createDraft(kind));setAddOpen(false);clearMessages();}
  function closeEditor(){setEditing(undefined);setApiKey('');clearMessages();}

  if(!native) {
    const managed = managedAI();
    if (managed) return <section className="panel llm-settings web-ai-settings">
      <h2>WorkoutSmart AI</h2>
      <p>{managed.providers[0] ? managed.providers[0].name+' · '+managed.providers[0].model : 'Chưa có dịch vụ AI trực tuyến.'}</p>
      <p>Hôm nay đã dùng {managed.used} / {managed.limit} lượt. Hạn mức làm mới lúc 07:00 giờ Việt Nam.</p>
      <p>Dịch vụ do WorkoutSmart cung cấp. Bạn chọn dữ liệu gửi đi ngay trong ô chat và duyệt từng đề xuất trước khi lưu.</p>
    </section>;
    const services = getWebAssistant()?.providers;
    const email = getAccountEmail();
    const configured = services?.some(service=>service.configured);
    return <section className="panel llm-settings llm-browser-fallback web-ai-settings">
      <h2>Nhà cung cấp AI</h2>
      <p>{bridge?'Nhập khóa cá nhân để kết nối trực tiếp. Chỉ câu hỏi bạn gửi được chuyển tới dịch vụ AI.':configured ? 'Máy chủ đã cấp khóa cho một số dịch vụ. Bạn cũng có thể nhập khóa API của riêng mình.' : 'Bạn có thể dùng Trợ lý AI ngoại tuyến ngay, hoặc nhập khóa API của riêng mình để hỏi dịch vụ từ xa.'}</p>
      {onOpenAssistant && <button type="button" className="primary" onClick={onOpenAssistant}>Mở Trợ lý AI</button>}
      {error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status" className="success">{notice}</p>}
      {services ? <>
        <ul className="web-ai-providers" aria-label="Trạng thái nhà cung cấp">
          {services.map(service=>{
            // The stored key is never read back into the page: only whether it exists.
            const own=readAiKey(email,service.id).length>0;
            return <li key={service.id}>
              <div className="web-ai-provider-status"><strong>{service.name}</strong><small>{service.model}</small>
                <span>{own ? hasTemporaryKey(email,service.id)&&!bridge?'Chỉ dùng trong phiên này':bridge?'Đã bật · khóa cá nhân':'Đang dùng khóa của bạn trên trình duyệt này' : service.configured ? 'Đã cấp khóa' : 'Chưa cấp khóa'}</span></div>
              {bridge&&own&&<button type="button" className="secondary" disabled={busy} onClick={()=>{if(confirm('Gửi câu hỏi thử đến '+service.name+'? Dịch vụ có thể tính phí.'))void runAction(()=>askDirect(service.id,readAiKey(email,service.id),'Trả lời ngắn gọn: OK'),service.name+' đã phản hồi.')}}>Thử kết nối</button>}
              {own ? <button type="button" className="secondary" onClick={()=>clearWebKey(service)}>{bridge?"Xóa khóa":"Xóa khóa đã lưu"}</button>
                : <details className="add-key"><summary>{service.configured?"Dùng khóa riêng":"Kết nối"}</summary><ValidatedForm className="web-ai-key-entry" onSubmit={event=>{event.preventDefault();saveWebKey(service)}}>
                  <label className="field">Khóa API {service.name}<input aria-label={`Khóa API ${service.name}`} type="password" data-api-key="" required autoComplete="off" spellCheck={false} maxLength={512} value={inlineKeys[service.id]??''} onChange={event=>setInlineKeys(current=>({...current,[service.id]:event.target.value}))}/></label>
                  <button className="secondary">{bridge?"Bật AI":"Lưu khóa"}</button>
                </ValidatedForm></details>}
            </li>;
          })}
        </ul>
        {bridge ? <p>Khóa cá nhân chỉ nằm trong bộ nhớ đến khi bạn đóng hoặc tải lại ứng dụng. Chọn dịch vụ trong Trợ lý AI. Khi không có mạng, bạn vẫn dùng được các lệnh ngoại tuyến.</p> : <p>Khóa nhập ở đây được lưu trong trình duyệt này cho tài khoản {email} và gửi kèm mỗi câu hỏi; máy chủ không lưu và không đồng bộ sang thiết bị khác. Khi có khóa của bạn, nó được dùng thay cho khóa do máy chủ cấp.</p>}
      </> : <p>Cấu hình nhà cung cấp cá nhân chỉ khả dụng trong ứng dụng desktop.</p>}
    </section>;
  }

  if(editing)return <section className="panel llm-settings llm-provider-subpage" aria-labelledby="llm-editor-title">
    <div className="llm-subpage-nav"><button type="button" className="llm-ghost-button" onClick={closeEditor} aria-label="Quay lại LLM Providers"><MaterialIcon name="chevron_left"/> <span>LLM Providers</span></button></div>
    <div className="llm-subpage-heading"><ProviderGlyph kind={editing.kind}/><div><h2 id="llm-editor-title">{editing.id?editing.name:`Thêm ${catalog[editing.kind].name}`}</h2><p>{catalog[editing.kind].description}</p></div></div>
    {error&&<p role="alert" className="error">{error}</p>}
    <ValidatedForm className="llm-provider-form" onSubmit={saveProvider}>
      <div className="llm-form-row"><div><label htmlFor="llm-provider-kind">Loại provider</label><p>Protocol dùng để giao tiếp với endpoint.</p></div><select id="llm-provider-kind" value={editing.kind} disabled={Boolean(editing.id)} onChange={event=>setEditing(createDraft(event.target.value as ProviderKind))}>{Object.entries(catalog).map(([value,item])=><option value={value} key={value}>{item.name}</option>)}</select></div>
      <div className="llm-form-row"><div><label htmlFor="llm-provider-name">Tên provider</label><p>Tên hiển thị trong Settings và model selector.</p></div><input id="llm-provider-name" required maxLength={80} value={editing.name} onChange={event=>setEditing({...editing,name:event.target.value})}/></div>
      <div className="llm-form-row"><div><label htmlFor="llm-base-url">API URL</label><p>Remote endpoint phải dùng HTTPS; HTTP chỉ dành cho loopback local.</p></div><input id="llm-base-url" required type="url" maxLength={2048} value={editing.baseUrl} onChange={event=>setEditing({...editing,baseUrl:event.target.value})}/></div>
      <div className="llm-form-row"><div><label htmlFor="llm-model-id">Model ID</label><p>Model mặc định của provider này.</p></div><div className="llm-field-stack"><input id="llm-model-id" required maxLength={200} list="provider-models" value={editing.modelId} onChange={event=>setEditing({...editing,modelId:event.target.value})}/><datalist id="provider-models">{selected?.models.map(model=><option value={model.modelId} key={model.modelId}>{model.displayName}</option>)}</datalist>{editing.id&&<button type="button" className="llm-outlined-button" disabled={busy} onClick={()=>void runAction(()=>discoverLlmModels(editing.id!),'Đã cập nhật model catalog.')}>Tải danh sách model</button>}</div></div>
      {editing.credentialRequired&&<div className="llm-form-row"><div><label htmlFor="llm-api-key">API key</label><p>{editing.id?'Để trống để giữ key hiện tại.':'Key được lưu trong Windows Credential Manager.'}</p></div><input id="llm-api-key" data-api-key="" maxLength={512} aria-label="API key provider" type="password" autoComplete="off" placeholder="xxxxxxxxxxxxxxxxxxxx" value={apiKey} onChange={event=>setApiKey(event.target.value)}/></div>}
      <div className="llm-form-row"><div><span className="llm-field-label">Trạng thái</span><p>Provider đã tắt sẽ không xuất hiện trong model selector.</p></div><label className="llm-checkbox"><input type="checkbox" checked={editing.enabled} onChange={event=>setEditing({...editing,enabled:event.target.checked})}/><span>Bật provider</span></label></div>
      <div className="llm-form-row"><div><span className="llm-field-label">Model mặc định</span><p>Dùng provider này khi mở cuộc trò chuyện mới.</p></div><label className="llm-checkbox"><input type="checkbox" checked={editing.isDefault} onChange={event=>setEditing({...editing,isDefault:event.target.checked})}/><span>Đặt làm mặc định</span></label></div>
      {editing.id&&<div className="llm-provider-utilities"><button type="button" className="llm-outlined-button" disabled={busy||!editing.enabled||Boolean(selected?.credentialRequired&&!selected.configured)} onClick={()=>void runAction(()=>testLlmProvider(editing.id!),'Kết nối thành công.')}>Kiểm tra kết nối</button><button type="button" className="llm-danger-button" disabled={busy} onClick={()=>{if(window.confirm(`Xóa provider ${editing.name}?`))void runAction(()=>deleteLlmProvider(editing.id!),`Đã xóa provider ${editing.name}.`).then(deleted=>{if(deleted)setEditing(undefined);});}}>Xóa provider</button></div>}
      <div className="llm-form-actions"><button type="button" className="llm-ghost-button" onClick={closeEditor}>Hủy</button><button className="llm-filled-button" disabled={busy}>{busy?'Đang lưu…':'Lưu provider'}</button></div>
    </ValidatedForm>
  </section>;

  return <section className="panel llm-settings" aria-labelledby="llm-settings-title">
    <div className="llm-settings-heading"><div><h2 id="llm-settings-title">LLM Providers</h2><p>Thêm provider để sử dụng các tính năng AI của WorkoutSmart.</p></div><div className="llm-add-provider"><button type="button" className="llm-outlined-button" aria-expanded={addOpen} aria-haspopup="menu" onClick={()=>setAddOpen(value=>!value)}>＋ Thêm provider</button>{addOpen&&<div className="llm-provider-menu" role="menu"><span>Providers</span>{(['openai','anthropic','gemini','openrouter','ollama'] as ProviderKind[]).map(kind=><button type="button" role="menuitem" key={kind} onClick={()=>openNew(kind)}><ProviderGlyph kind={kind}/>{catalog[kind].name}</button>)}<span>Compatible APIs</span><button type="button" role="menuitem" onClick={()=>openNew('openai_compatible')}><ProviderGlyph kind="openai_compatible"/>OpenAI</button><button type="button" role="menuitem" onClick={()=>openNew('anthropic')}><ProviderGlyph kind="anthropic"/>Anthropic</button></div>}</div></div>
    {error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status" className="success">{notice}</p>}
    <div className="llm-provider-list">{providers.length===0&&<p className="llm-empty-provider">Chưa có provider. Chọn “Thêm provider” để bắt đầu.</p>}{providers.map(provider=><section className="llm-provider-section" key={provider.id} aria-labelledby={`provider-${provider.id}`}>
      <div className="llm-provider-header"><ProviderGlyph kind={provider.kind}/><h3 id={`provider-${provider.id}`}>{provider.name}</h3>{provider.isDefault&&<span>Mặc định</span>}<div/></div>
      <div className="llm-provider-body">
        {provider.credentialRequired?(provider.configured?<div className="llm-configured-key"><MaterialIcon name="check"/><strong>API key đã cấu hình</strong><button type="button" className="llm-outlined-button" disabled={busy} onClick={()=>void runAction(()=>deleteLlmCredential(provider.id),`Đã đặt lại API key của ${provider.name}.`)}>Đặt lại key</button></div>:<div className="llm-api-key-row"><div><strong>API key</strong><p>{catalog[provider.kind].description} Key chỉ được lưu trong kho credential của hệ điều hành.</p></div><div className="llm-key-control"><input aria-label={`${provider.name} API key`} type="password" autoComplete="off" placeholder="xxxxxxxxxxxxxxxxxxxx" value={inlineKeys[provider.id]??''} onKeyDown={event=>confirmInlineKey(event,provider)} onChange={event=>setInlineKeys(current=>({...current,[provider.id]:event.target.value}))}/><button type="button" className="llm-outlined-button" disabled={busy} onClick={()=>void saveInlineKey(provider)}>Lưu key</button></div></div>):<div className="llm-local-provider-note"><strong>Không cần API key</strong><p>{catalog[provider.kind].description}</p></div>}
        <div className="llm-configure-row"><div><strong>Cấu hình provider</strong><p>{provider.selectedModelId??'Chưa chọn model'} · {provider.enabled?'Đang bật':'Đã tắt'}</p></div><button type="button" className="llm-ghost-button" onClick={()=>{setEditing(createDraft(provider.kind,provider));clearMessages();}}>Cấu hình <MaterialIcon name="chevron_right"/></button></div>
      </div>
    </section>)}</div>
  </section>;
}
