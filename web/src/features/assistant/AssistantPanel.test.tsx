import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { attachAccount } from '../../account/storage';
import { removeAiKey, saveAiKey } from '../../account/aiKeys';
import AssistantPanel from './AssistantPanel';

const profile={displayName:'Đạt',age:30,heightCm:170,weightKg:70,sex:'male' as const,activityLevel:'moderate' as const,goalType:'weight_loss' as const,calorieStrategy:'suggested' as const,timezone:'Asia/Ho_Chi_Minh'};
afterEach(()=>{delete (window as Window&{__TAURI__?:unknown}).__TAURI__;attachAccount(undefined);localStorage.clear();jest.restoreAllMocks();});

test('web assistant offers a provider once the user stores a key and sends that key with the question',async()=>{
  attachAccount({email:'owner@example.test',version:0,documents:{},assistant:{providers:[
    {id:'groq',name:'Groq',model:'openai/gpt-oss-20b',configured:false},
  ]}});
  const fetcher=jest.fn();
  global.fetch=fetcher;
  fetcher.mockResolvedValueOnce({ok:true,json:async()=>({text:'Mở mục Lịch tập.'})});
  render(<AssistantPanel profile={profile} onProfileSaved={jest.fn()} onClose={jest.fn()} onOpenSettings={jest.fn()}/>);
  expect(screen.queryByLabelText('Chế độ trả lời')).not.toBeInTheDocument();
  // Saving a key elsewhere on the page makes the provider usable immediately.
  act(()=>{saveAiKey('owner@example.test','groq','browser-key-for-groq');});
  fireEvent.change(screen.getByLabelText('Chế độ trả lời'),{target:{value:'groq'}});
  expect(screen.getByText('Khi bấm Gửi, câu hỏi này được gửi đến Groq.')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Tin nhắn cho trợ lý'),{target:{value:'Cách mở lịch tập?'}});
  fireEvent.click(screen.getByRole('button',{name:'Gửi'}));
  expect(await screen.findByText('Mở mục Lịch tập.')).toBeInTheDocument();
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
    email:'owner@example.test',providerId:'groq',prompt:'Cách mở lịch tập?',apiKey:'browser-key-for-groq',
  });
  act(()=>{removeAiKey('owner@example.test','groq');});
});

test('right panel keeps offline assistant and explicit proposal confirmation',async()=>{
  const saved=jest.fn();
  render(<AssistantPanel profile={profile} onProfileSaved={saved} onClose={jest.fn()} onOpenSettings={jest.fn()}/>);
  fireEvent.change(screen.getByLabelText('Tin nhắn cho trợ lý'),{target:{value:'Tôi nên giảm bao nhiêu calo?'}});
  fireEvent.click(screen.getByRole('button',{name:'Gửi'}));
  expect(await screen.findByText('Xem trước thay đổi')).toBeInTheDocument();
  expect(saved).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Xác nhận áp dụng'}));
  await waitFor(()=>expect(saved).toHaveBeenCalledTimes(1));
});

test('loads native provider selector and closes with Escape',async()=>{
  const close=jest.fn();
  const thread={id:'00000000-0000-0000-0000-000000000010',title:'Cuộc trò chuyện mới',archived:false,createdAtUtc:'2026-11-22',updatedAtUtc:'2026-11-22',messages:[]};
  (window as Window&{__TAURI__?:unknown}).__TAURI__={core:{invoke:async(command:string)=>{if(command==='list_llm_providers')return [{id:'00000000-0000-0000-0000-000000000001',kind:'openai',name:'OpenAI',baseUrl:'https://api.openai.com/v1',enabled:true,isDefault:true,credentialRequired:true,configured:true,customHeaders:{},models:[{modelId:'gpt-test',displayName:'GPT Test',supportsTools:true,supportsStreaming:true,isDefault:true,source:'custom'}],selectedModelId:'gpt-test'}];if(command==='list_assistant_threads')return [];if(command==='create_assistant_thread'||command==='load_assistant_thread')return thread;return undefined;}}};
  render(<AssistantPanel profile={profile} onProfileSaved={jest.fn()} onClose={close} onOpenSettings={jest.fn()}/>);
  expect(await screen.findByRole('option',{name:'OpenAI'})).toBeInTheDocument();
  expect(screen.getByRole('option',{name:'GPT Test'})).toBeInTheDocument();
  expect(screen.getByRole('option',{name:'Cuộc trò chuyện mới'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Tạo thread mới'})).toBeInTheDocument();
  fireEvent.keyDown(window,{key:'Escape'});
  expect(close).toHaveBeenCalled();
});

test('switches, renames and archives local threads through typed IPC',async()=>{
  const first={id:'00000000-0000-0000-0000-000000000011',title:'Thread một',archived:false,createdAtUtc:'2026-11-22',updatedAtUtc:'2026-11-22'};
  const second={id:'00000000-0000-0000-0000-000000000012',title:'Thread hai',archived:false,createdAtUtc:'2026-11-22',updatedAtUtc:'2026-11-22'};
  let threads=[first,second]; const calls:string[]=[];
  jest.spyOn(window,'prompt').mockReturnValue('Thread đã đổi tên');
  (window as Window&{__TAURI__?:unknown}).__TAURI__={core:{invoke:async(command:string,args?:unknown)=>{calls.push(command);if(command==='list_llm_providers')return [];if(command==='list_assistant_threads')return threads;if(command==='load_assistant_thread'){const id=(args as {threadId:string}).threadId;const thread=threads.find(item=>item.id===id)??first;return {...thread,messages:[{id:`message-${id}`,sequence:1,role:'assistant',content:`Nội dung ${thread.title}`,createdAtUtc:'2026-11-22'}]};}if(command==='rename_assistant_thread'){const input=(args as {input:{threadId:string;title:string}}).input;threads=threads.map(item=>item.id===input.threadId?{...item,title:input.title}:item);return {...threads[0],messages:[]};}if(command==='archive_assistant_thread'){const id=(args as {input:{threadId:string}}).input.threadId;threads=threads.filter(item=>item.id!==id);return;}return undefined;}}};
  render(<AssistantPanel profile={profile} onProfileSaved={jest.fn()} onClose={jest.fn()} onOpenSettings={jest.fn()}/>);
  expect(await screen.findByText('Nội dung Thread một')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Chọn thread'),{target:{value:second.id}});
  expect(await screen.findByText('Nội dung Thread hai')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Đổi tên'}));
  await waitFor(()=>expect(screen.getByRole('option',{name:'Thread đã đổi tên'})).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button',{name:'Lưu trữ'}));
  await waitFor(()=>expect(calls).toContain('archive_assistant_thread'));
});

