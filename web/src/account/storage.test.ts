import { removeAiKey, saveAiKey } from './aiKeys';
import { askWebAssistant, attachAccount, getWebAssistantProviders, readItem, writeItems } from './storage';

test('keeps personal data in memory and advances the version only after server success',async()=>{
  await writeItems({old:'desktop'});
  expect(readItem('old')).toBe('desktop');
  attachAccount({email:'owner@example.test',version:3,documents:{mine:'before'}});
  expect(readItem('old')).toBeNull();
  const fetcher = jest.fn();
  global.fetch = fetcher;
  fetcher.mockResolvedValueOnce({ok:false,status:409,json:async()=>({error:'Tải lại'})});
  await expect(writeItems({mine:'stale'})).rejects.toThrow('Tải lại');
  expect(readItem('mine')).toBe('before');
  fetcher.mockResolvedValueOnce({ok:true,json:async()=>({version:4})});
  const pending = writeItems({mine:'after'});
  await expect(writeItems({mine:'other'})).rejects.toThrow('Đang lưu');
  await pending;
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({email:'owner@example.test',version:3,changes:{mine:'after'}});
  expect(readItem('mine')).toBe('after');
  expect(localStorage.getItem('mine')).toBeNull();
});

test('offers providers backed by the server or by a key kept in this browser and sends that key',async()=>{
  const fetcher = jest.fn();
  global.fetch = fetcher;
  attachAccount({email:'owner@example.test',version:0,documents:{},assistant:{providers:[
    {id:'groq',name:'Groq',model:'openai/gpt-oss-20b',configured:false},
    {id:'openai',name:'OpenAI',model:'gpt-5-mini',configured:true},
    {id:'gemini',name:'Google Gemini',model:'gemini-3.1-flash-lite',configured:false},
  ]}});
  expect(getWebAssistantProviders().map(({id,ownKey})=>[id,ownKey])).toEqual([['openai',false]]);
  saveAiKey('owner@example.test','groq','browser-key-for-groq');
  expect(getWebAssistantProviders().map(({id,ownKey})=>[id,ownKey])).toEqual([['groq',true],['openai',false]]);
  fetcher.mockResolvedValueOnce({ok:true,json:async()=>({text:'Mở mục Lịch tập.'})});
  expect(await askWebAssistant('groq','Cách mở lịch tập?')).toEqual({text:'Mở mục Lịch tập.'});
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
    email:'owner@example.test',providerId:'groq',prompt:'Cách mở lịch tập?',apiKey:'browser-key-for-groq',
  });
  // A provider served by the operator key goes out without any key field.
  fetcher.mockResolvedValueOnce({ok:true,json:async()=>({text:'Xin chào.'})});
  await askWebAssistant('openai','Xin chào');
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({email:'owner@example.test',providerId:'openai',prompt:'Xin chào'});
  await expect(askWebAssistant('gemini','Xin chào')).rejects.toThrow('chưa được cấu hình');
  removeAiKey('owner@example.test','groq');
  expect(getWebAssistantProviders().map(({id})=>id)).toEqual(['openai']);
  attachAccount(undefined);
});
