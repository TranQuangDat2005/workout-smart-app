import { transaction } from './database.mjs';
const instructions = 'Bạn là trợ lý giải thích cách dùng WorkoutSmart bằng tiếng Việt. Trả lời ngắn gọn. Dùng các số liệu do người dùng cung cấp khi giải thích. Hướng dẫn mở công cụ trong ứng dụng để tính TDEE, macro và chỉnh lịch. Không đặt mục tiêu cá nhân, kê đơn hoặc tuyên bố đã thay đổi dữ liệu.';
const outputLimit = 512;
const providers = [
  {id:'groq',name:'Groq',model:'openai/gpt-oss-20b',url:'https://api.groq.com/openai/v1/chat/completions',
    options:{max_completion_tokens:outputLimit,reasoning_effort:'low',reasoning_format:'hidden'}},
  {id:'openai',name:'OpenAI',model:'gpt-5-mini',url:'https://api.openai.com/v1/chat/completions',
    options:{max_completion_tokens:outputLimit,reasoning_effort:'minimal',store:false}},
  {id:'gemini',name:'Google Gemini',model:'gemini-3.1-flash-lite',
    url:'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent'},
  {id:'openrouter',name:'OpenRouter',model:'openai/gpt-oss-20b',url:'https://openrouter.ai/api/v1/chat/completions',
    options:{max_tokens:outputLimit,provider:{data_collection:'deny',require_parameters:true}}},
];

function providerRequest(provider, key, question) {
  if (provider.id === 'gemini') return {
    headers: {'x-goog-api-key':key},
    body: {
      systemInstruction:{parts:[{text:instructions}]},
      contents:[{role:'user',parts:[{text:question}]}],
      generationConfig:{maxOutputTokens:outputLimit,thinkingConfig:{thinkingLevel:'minimal'}},
    },
  };
  return {
    headers: {Authorization:'Bearer '+key},
    body: {
      model:provider.model,
      ...provider.options,
      messages:[{role:'system',content:instructions},{role:'user',content:question}],
    },
  };
}

function providerText(provider, output) {
  if (provider.id === 'gemini') {
    const parts = output?.candidates?.[0]?.content?.parts;
    return Array.isArray(parts)
      ? parts.filter(part=>!part?.thought && typeof part?.text === 'string').map(part=>part.text).join('')
      : '';
  }
  return output?.choices?.[0]?.message?.content;
}

export function createWebAssistant(db, { keys = {}, transport = fetch } = {}) {
  const available = new Map(providers.map(provider=>[provider.id,{...provider,key:keys[provider.id]?.trim()}]));
  let active = 0;
  const status = { providers: [...available.values()].map(({id,name,model,key})=>({id,name,model,configured:Boolean(key)})) };
  const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

  async function reserve(owner) {
    await transaction(db, async client => {
      // Serialize the global daily quota across all API processes.
      await client.query('SELECT pg_advisory_xact_lock(510244, 2)');
      const day = new Date().toISOString().slice(0,10);
      await client.query('DELETE FROM assistant_usage WHERE day < $1',[day]);
      const [{total,used}] = (await client.query(
        'SELECT COALESCE(SUM(count),0)::int AS total, COALESCE(MAX(count) FILTER (WHERE owner=$1),0) AS used FROM assistant_usage WHERE day=$2',
        [owner,day])).rows;
      if (total >= 200 || used >= 20) fail(429,'Đã hết lượt AI hôm nay. Bạn có thể tiếp tục dùng trợ lý ngoại tuyến.');
      await client.query('INSERT INTO assistant_usage(day,owner,count) VALUES($1,$2,1) ON CONFLICT(day,owner) DO UPDATE SET count=assistant_usage.count+1',[day,owner]);
    });
  }

  async function ask(owner, prompt, providerId, apiKey) {
    const provider = available.get(providerId);
    if (!provider) fail(400,'Hãy chọn một nhà cung cấp AI.');
    // A key sent by the browser belongs to the user: it is used for this request only and never kept.
    const ownKey = typeof apiKey === 'string' ? apiKey.trim() : '';
    if (ownKey && !/^[\x21-\x7e]{8,512}$/.test(ownKey)) fail(400,'Khóa API không hợp lệ.');
    const key = ownKey || provider.key;
    if (!key) fail(503,`Chưa có khóa API cho ${provider.name}. Hãy nhập khóa của bạn trong Cài đặt hoặc dùng ngoại tuyến.`);
    const question = typeof prompt === 'string' ? prompt.trim() : '';
    if (!question || question.length > 4000) fail(400,'Câu hỏi phải có từ 1 đến 4.000 ký tự.');
    if (active >= 3) fail(429,'Trợ lý đang bận. Vui lòng thử lại.');
    active += 1;
    try {
      await reserve(owner);
      const request = providerRequest(provider,key,question);
      const response = await transport(provider.url, {
        method: 'POST',
        headers: {'Content-Type':'application/json', ...request.headers},
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify(request.body),
      });
      if (response.status === 429) fail(429,`${provider.name} đang giới hạn lượt gọi. Hãy thử lại hoặc đổi chế độ.`);
      if (response.status === 401 || response.status === 403) fail(502,`${provider.name} từ chối khóa API. Hãy kiểm tra khóa rồi thử lại.`);
      if (!response.ok) fail(502,`${provider.name} chưa trả lời được. Hãy thử lại hoặc đổi chế độ.`);
      const output = await response.json();
      const text = providerText(provider,output);
      if (typeof text !== 'string' || !text.trim()) fail(502,`${provider.name} chưa trả về văn bản. Hãy thử lại hoặc đổi chế độ.`);
      return { text:text.trim().slice(0,12000) };
    } catch (error) {
      if (error.status) throw error;
      fail(502,`Không thể kết nối ${provider.name}. Hãy thử lại hoặc đổi chế độ.`);
    } finally { active -= 1; }
  }
  return {status,ask};
}
