import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import LlmProviderSettings from './LlmProviderSettings';

type Call={command:string;args?:unknown};
const provider={
  id:'00000000-0000-0000-0000-000000000099',kind:'openai',name:'OpenAI',baseUrl:'https://api.openai.com/v1',
  enabled:true,isDefault:true,credentialRequired:true,configured:false,customHeaders:{},selectedModelId:'gpt-5-mini',
  models:[{modelId:'gpt-5-mini',displayName:'GPT-5 mini',isDefault:true,supportsTools:true,supportsStreaming:true,source:'builtin'}],
};

function nativeMock(initial:unknown[]=[]){
  const calls:Call[]=[];let providers=initial;
  (window as Window&{__TAURI__?:unknown}).__TAURI__={core:{invoke:async(command:string,args?:unknown)=>{
    calls.push({command,args});
    if(command==='list_llm_providers')return providers;
    if(command==='save_llm_provider'){const input=(args as {input:Record<string,unknown>}).input;const saved={...provider,...input,id:input.id??provider.id,configured:false,models:[{...provider.models[0],modelId:input.modelId,displayName:input.modelId}],selectedModelId:input.modelId};providers=[saved];return saved;}
    if(command==='set_llm_provider_credential'){providers=providers.map(item=>({...item as object,configured:true}));return providers[0];}
    if(command==='delete_llm_provider_credential'){providers=providers.map(item=>({...item as object,configured:false}));return undefined;}
    return undefined;
  }}};
  return calls;
}

afterEach(()=>{delete (window as Window&{__TAURI__?:unknown}).__TAURI__;localStorage.clear();jest.restoreAllMocks();});

test('browser mode exposes no secret input',()=>{
  render(<LlmProviderSettings/>);
  expect(screen.getByText(/chỉ khả dụng trong ứng dụng desktop/i)).toBeInTheDocument();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
});

test('opens Zed-style provider menu and configuration sub-page',async()=>{
  nativeMock();render(<LlmProviderSettings/>);
  fireEvent.click(await screen.findByRole('button',{name:/thêm provider/i}));
  const menu=screen.getByRole('menu');
  expect(within(menu).getByText('Compatible APIs')).toBeInTheDocument();
  fireEvent.click(within(menu).getAllByRole('menuitem',{name:/openai/i})[0]);
  expect(screen.getByRole('heading',{name:'Thêm OpenAI'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Quay lại LLM Providers'})).toBeInTheDocument();
});

test('creates provider and sends credential through write-only IPC',async()=>{
  const calls=nativeMock();render(<LlmProviderSettings/>);
  fireEvent.click(await screen.findByRole('button',{name:/thêm provider/i}));
  fireEvent.click(within(screen.getByRole('menu')).getAllByRole('menuitem',{name:/openai/i})[0]);
  fireEvent.change(screen.getByLabelText('API key provider'),{target:{value:'secret-marker-value'}});
  fireEvent.click(screen.getByRole('button',{name:'Lưu provider'}));
  await waitFor(()=>expect(calls.some(call=>call.command==='set_llm_provider_credential')).toBe(true));
  expect(screen.queryByLabelText('API key provider')).not.toBeInTheDocument();
  expect(JSON.stringify(localStorage)).not.toContain('secret-marker-value');
});

test('saves inline key on Enter then shows configured state and reset action',async()=>{
  const calls=nativeMock([provider]);render(<LlmProviderSettings/>);
  const input=await screen.findByLabelText('OpenAI API key');
  fireEvent.change(input,{target:{value:'secret-marker-value'}});
  fireEvent.keyDown(input,{key:'Enter'});
  await waitFor(()=>expect(screen.getByText('API key đã cấu hình')).toBeInTheDocument());
  expect(calls.some(call=>call.command==='set_llm_provider_credential')).toBe(true);
  expect(screen.getByRole('button',{name:'Đặt lại key'})).toBeInTheDocument();
});

test('keeps configuration context and reports frontend validation errors',async()=>{
  nativeMock([provider]);render(<LlmProviderSettings/>);
  fireEvent.click(await screen.findByRole('button',{name:/cấu hình/i}));
  fireEvent.change(screen.getByLabelText('Tên provider'),{target:{value:' '}});
  fireEvent.click(screen.getByRole('button',{name:'Lưu provider'}));
  expect(screen.getByRole('alert')).toHaveTextContent('Tên provider không được để trống');
  expect(screen.getByRole('button',{name:'Quay lại LLM Providers'})).toBeInTheDocument();
  expect(screen.getByLabelText('Tên provider')).toHaveValue(' ');
});
