import {testDatabase} from './test-database.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {scryptSync} from 'node:crypto';
import {accountApi} from './accounts.mjs';

test('private workspaces, independent sessions, stale writes and logout', async t => {
  const api = await accountApi((await testDatabase(t)).url);
  const server = createServer(api.handle);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await api.close();});
  const base = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const call = (route,data,cookie='',headers={}) => fetch(base+route,{
    method:data === undefined ? 'GET' : 'POST',headers:{cookie,'Content-Type':'application/json','X-Workout-Request':'1',...headers},
    body:JSON.stringify(data),
  });
  const alice = {email:'alice@example.test',password:'test password for alice'};
  const bob = {email:'bob@example.test',password:'test password for bob'};
  async function session(route,user) {
    const res = await call(route,user);
    assert.equal(res.status,200);
    const cookie = res.headers.get('set-cookie');
    for(const flag of ['HttpOnly','Secure','SameSite=Strict']) assert.ok(cookie.includes(flag));
    return cookie.split(';')[0];
  }
  const key = 'workoutsmart.web.profile.v1';
  const profile={displayName:'Alice',age:28,sex:'female',heightCm:168,weightKg:60,activityLevel:'light',goalType:'maintain',timezone:'UTC'};
  const data = {email:alice.email,version:0,changes:{[key]:JSON.stringify(profile)}};
  assert.equal((await call('state')).status,401);
  assert.equal((await call('state',data)).status,401);
  // Anonymous uploads are refused by the session check, before any body parsing.
  assert.equal((await call('state',data,'',{'Content-Type':'text/plain'})).status,401);
  assert.equal((await call('register',{...alice,password:'short'})).status,400);
  assert.equal((await call('register',{...alice,password:' '.repeat(14)})).status,400);
  const a = await session('register',alice);
  const b = await session('register',bob);
  const phone = await session('login',alice);
  assert.equal((await call('register',alice)).status,409);
  assert.equal((await call('login',{...alice,password:bob.password})).status,401);
  assert.equal((await call('state',data,a,{'X-Workout-Request':''})).status,403);
  assert.equal((await call('state',data,b)).status,409);
  const writes = await Promise.all([a,phone].map(cookie => call('state',data,cookie)));
  assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
  assert.equal((await call('state',data,phone)).status,409);
  assert.deepEqual((await (await call('state',undefined,phone)).json()).documents,data.changes);
  assert.deepEqual((await (await call('state',undefined,b)).json()).documents,{});
  assert.equal((await call('assistant',{email:bob.email,providerId:'gemini',prompt:'Xin chào'},b)).status,503);
  assert.equal((await call('state',{...data,email:bob.email,changes:{illegal:'[]'}},b)).status,400);
  assert.equal((await call('state',{...data,email:bob.email,changes:{[key]:'invalid'}},b)).status,400);
  assert.equal((await call('state',{...data,email:bob.email,changes:{[key]:JSON.stringify({...profile,displayName:'Bob'})}},b)).status,200);
  assert.deepEqual((await (await call('state',undefined,a)).json()).documents,data.changes);
  assert.equal((await call('logout',{email:alice.email},a)).status,200);
  assert.equal((await call('state',undefined,a)).status,401);
  assert.equal((await call('state',undefined,phone)).status,200);
});

test('browser AI is authenticated, sends just the prompt, and enforces its daily limit', async t => {
  const key = 'synthetic-provider-key';
  let calls = 0;
  const api = await accountApi((await testDatabase(t)).url, {assistantOptions:{
    keys:{groq:key,openai:'openai-test',gemini:'gemini-test',openrouter:'router-test'},
    transport:async (url, options)=>{
      calls++;
      assert.equal(options.redirect,'error');
      const payload = JSON.parse(options.body);
      if (url === 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent') {
        assert.equal(options.headers['x-goog-api-key'],'gemini-test');
        assert.equal(options.headers.Authorization,undefined);
        assert.deepEqual(payload.contents,[{role:'user',parts:[{text:'Cách mở lịch tập?'}]}]);
        assert.equal(payload.generationConfig.maxOutputTokens,512);
        return Response.json({candidates:[{content:{parts:[{thought:true,text:'hidden'},{text:'Mở mục Lịch tập.'}]}}]});
      }
      assert.deepEqual(payload.messages.slice(1),[{role:'user',content:'Cách mở lịch tập?'}]);
      if (url === 'https://api.openai.com/v1/chat/completions') {
        assert.equal(options.headers.Authorization,'Bearer openai-test');
        assert.equal(payload.model,'gpt-5-mini');
        assert.equal(payload.store,false);
        assert.equal(payload.max_completion_tokens,512);
      } else if (url === 'https://openrouter.ai/api/v1/chat/completions') {
        assert.equal(options.headers.Authorization,'Bearer router-test');
        assert.equal(payload.model,'openai/gpt-oss-20b');
        assert.deepEqual(payload.provider,{data_collection:'deny',require_parameters:true});
        assert.equal(payload.max_tokens,512);
      } else {
        assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');
        assert.equal(options.headers.Authorization,'Bearer '+key);
        assert.equal(payload.max_completion_tokens,512);
        if (calls === 2) return new Response(key,{status:401});
      }
      return Response.json({choices:[{message:{content:'Mở mục Lịch tập.'}}]});
    },
  }});
  const server = createServer(api.handle);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await api.close();});
  const base = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const post = (route, data, cookie='') => fetch(base+route,{
    method:'POST',headers:{cookie,'Content-Type':'application/json','X-Workout-Request':'1'},body:JSON.stringify(data),
  });
  const email = 'assistant@example.test';
  const question = {email,providerId:'groq',prompt:'Cách mở lịch tập?'};
  assert.equal((await post('assistant',question)).status,401);
  const account = await post('register',{email,password:'synthetic test password'});
  assert.equal(account.status,200);
  const cookie = account.headers.get('set-cookie').split(';')[0];
  const state = await (await fetch(base+'state',{headers:{cookie}})).json();
  assert.deepEqual(state.assistant.providers.map(({id,configured})=>[id,configured]),
    [['groq',true],['openai',true],['gemini',true],['openrouter',true]]);
  assert.ok(!JSON.stringify(state).includes(key));
  assert.equal((await post('assistant',{...question,email:'other@example.test'},cookie)).status,409);
  assert.equal((await post('assistant',{...question,prompt:' '},cookie)).status,400);
  assert.equal((await post('assistant',{...question,providerId:'unknown'},cookie)).status,400);
  const reply = await post('assistant',question,cookie);
  assert.deepEqual(await reply.json(),{text:'Mở mục Lịch tập.'});
  const upstreamError = await post('assistant',question,cookie);
  assert.equal(upstreamError.status,502);
  assert.ok(!(await upstreamError.text()).includes(key));
  for (const providerId of ['openai','gemini','openrouter']) {
    const response = await post('assistant',{...question,providerId},cookie);
    assert.deepEqual(await response.json(),{text:'Mở mục Lịch tập.'});
  }
  for (let i=0;i<15;i++) assert.equal((await post('assistant',question,cookie)).status,200);
  assert.equal((await post('assistant',question,cookie)).status,429);
  assert.equal(calls,20);
  const after = await (await fetch(base+'state',{headers:{cookie}})).json();
  assert.equal(after.version,state.version);
  assert.deepEqual(after.documents,{});
});

// Every attempt costs one full scrypt derivation, so a small limit keeps this test quick.
test('login limits follow the client address only behind a trusted proxy', async t => {
  const started = async options => {
    const api = await accountApi((await testDatabase(t)).url, {loginLimit:2,...options});
    const server = createServer(api.handle);
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(async()=>{await new Promise(resolve=>server.close(resolve));await api.close();});
    return 'http://127.0.0.1:' + server.address().port + '/api/account/login';
  };
  const attempt = (url, address) => fetch(url,{
    method:'POST',
    headers:{'Content-Type':'application/json','X-Workout-Request':'1','X-Forwarded-For':address},
    body:JSON.stringify({email:'limit@example.test',password:'a password that does not match'}),
  }).then(response=>response.status);
  const trusted = await started({trustProxy:true});
  for (let i=0;i<2;i++) assert.equal(await attempt(trusted,'198.51.100.1'),401);
  assert.equal(await attempt(trusted,'198.51.100.1'),429);
  assert.equal(await attempt(trusted,'198.51.100.2'),401);
  for (let i=0;i<2;i++) assert.equal(await attempt(trusted,'unknown'),401);
  assert.equal(await attempt(trusted,'unknown'),429);
  const direct = await started();
  for (let i=0;i<2;i++) assert.equal(await attempt(direct,'198.51.100.'+(i+1)),401);
  assert.equal(await attempt(direct,'203.0.113.1'),429);
});

test('passwords use the current scrypt cost and 2.5.3 hashes upgrade at login', async t => {
  const {pool:reader,url} = await testDatabase(t);
  let api, server;
  t.after(async()=>{
    if (server) await new Promise(resolve=>server.close(resolve));
    await api?.close();
  });
  api = await accountApi(url);
  server = createServer(api.handle);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const headers = {'Content-Type':'application/json','X-Workout-Request':'1'};
  const login = (email,password) => fetch(base+'login',{method:'POST',headers,body:JSON.stringify({email,password})}).then(response=>response.status);
  const stored = async email => (await reader.query('SELECT salt,hash FROM account WHERE email=$1',[email])).rows[0];
  const password = 'legacy password for kari';
  const salt = '0123456789abcdef0123456789abcdef';
  // The bare hex hash is what the 2.5.3 server wrote with Node's default scrypt cost.
  const legacy = scryptSync(password,salt,64).toString('hex');
  await reader.query('INSERT INTO account(email,salt,hash) VALUES($1,$2,$3)',['kari@example.test',salt,legacy]);
  assert.equal(await login('kari@example.test','not the password for kari'),401);
  assert.equal((await stored('kari@example.test')).hash,legacy);
  assert.equal(await login('kari@example.test',password),200);
  const upgraded = (await stored('kari@example.test'));
  assert.equal(upgraded.salt,salt);
  assert.match(upgraded.hash,/^scrypt\$131072\$8\$1\$[a-f0-9]{128}$/);
  assert.notEqual(upgraded.hash.slice(-128),legacy);
  assert.equal(await login('kari@example.test',password),200);
  assert.equal((await stored('kari@example.test')).hash,upgraded.hash);
  const email = 'new@example.test';
  assert.equal((await fetch(base+'register',{method:'POST',headers,body:JSON.stringify({email,password})})).status,200);
  assert.match((await stored(email)).hash,/^scrypt\$131072\$8\$1\$[a-f0-9]{128}$/);
  assert.equal(await login(email,password),200);
  assert.equal(await login(email,'not the password for kari'),401);
  // Unknown parameters or a damaged row refuse the login instead of crashing.
  await reader.query('UPDATE account SET hash=$1 WHERE email=$2',['scrypt$999$9$9$' + 'ab'.repeat(64),email]);
  assert.equal(await login(email,password),401);
  await reader.query("UPDATE account SET hash='not a hash' WHERE email=$1",[email]);
  assert.equal(await login(email,password),401);
});

test('a key sent by the browser is used once, wins over the server key and is never kept or echoed', async t => {
  const {pool:reader,url} = await testDatabase(t);
  const own = 'browser-own-key-for-groq';
  const serverKey = 'server-key-owned-by-operator';
  const sent = [];
  let api, server;
  t.after(async()=>{
    if (server) await new Promise(resolve=>server.close(resolve));
    await api?.close();
  });
  api = await accountApi(url,{assistantOptions:{keys:{groq:serverKey},transport:async(url,options)=>{
    sent.push(options.headers.Authorization);
    return sent.length === 2 ? new Response('denied',{status:401}) : Response.json({choices:[{message:{content:'Mở mục Lịch tập.'}}]});
  }}});
  server = createServer(api.handle);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/account/';
  const email = 'keys@example.test';
  const registered = await fetch(base+'register',{method:'POST',
    headers:{'Content-Type':'application/json','X-Workout-Request':'1'},
    body:JSON.stringify({email,password:'a password for the key owner'})});
  const cookie = registered.headers.get('set-cookie').split(';')[0];
  const ask = extra => fetch(base+'assistant',{method:'POST',
    headers:{cookie,'Content-Type':'application/json','X-Workout-Request':'1'},
    body:JSON.stringify({email,providerId:'groq',prompt:'Cách mở lịch tập?',...extra})});

  // The user's own key replaces the operator key for this request.
  assert.equal((await ask({apiKey:own})).status,200);
  assert.equal(sent.at(-1),'Bearer '+own);
  // A rejected key is reported without echoing it.
  const denied = await ask({apiKey:own});
  assert.equal(denied.status,502);
  const text = await denied.text();
  assert.ok(text.includes('từ chối khóa API') && !text.includes(own),text);
  // Without a browser key the operator key still serves the request.
  assert.equal((await ask({})).status,200);
  assert.equal(sent.at(-1),'Bearer '+serverKey);
  // Keys that could break HTTP headers never reach the provider.
  for (const invalid of ['short','has space in it','tab\tkey','line\nbreak here','únicode-key-value']) {
    assert.equal((await ask({apiKey:invalid})).status,400,invalid);
  }
  assert.equal(sent.length,3);
  for (const table of ['account','session','assistant_usage']) {
    const stored = JSON.stringify((await reader.query('SELECT * FROM '+table)).rows);
    assert.ok(!stored.includes(own) && !stored.includes(serverKey));
  }
});

test('concurrent requests respect the shared PostgreSQL AI quota',async t=>{
  const {pool,url} = await testDatabase(t);
  const api = await accountApi(url);
  t.after(()=>api.close());
  const {createWebAssistant} = await import('./assistant.mjs');
  await pool.query("INSERT INTO account(email,salt,hash) SELECT i::text,'s','h' FROM generate_series(1,12) i");
  await pool.query("INSERT INTO assistant_usage(day,owner,count) SELECT $1,id,CASE WHEN id=10 THEN 19 ELSE 20 END FROM account WHERE id<=10",
    [new Date().toISOString().slice(0,10)]);
  const ask = owner => createWebAssistant(pool,{
    keys:{groq:'test-only'},
    transport:async()=>Response.json({choices:[{message:{content:'ok'}}]})
  }).ask(owner,'test','groq').then(()=>200,error=>error.status);
  assert.deepEqual((await Promise.all([ask(11),ask(12)])).sort(),[200,429]);
});
