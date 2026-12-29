import test from 'node:test';
import assert from 'node:assert/strict';
import { testDatabase } from './test-database.mjs';
import { applyMigrations } from './migrations.mjs';
import { saasApi } from './saas.mjs';
import { signature } from './payos.mjs';
import { retrieve } from './retrieval.mjs';

test('Vietnamese retrieval ranks approved snippets using only the question', () => {
  const items = [
    { title: 'Kéo xà', content: 'Hướng dẫn khác' },
    { title: 'Ghi chú', content: 'bài khác\n\nGiữ thân khi hít đất' },
  ];
  const hits = retrieve(items, 'WS1\n' + JSON.stringify({ data: 'Kéo xà', question: 'hit dat' }));
  assert.equal(hits.length, 1);
  assert.match(hits[0].text, /Giữ thân/);
  assert.deepEqual(retrieve(items, 'WS1\n{}'), []);
  assert.deepEqual(retrieve(items, 'và của'), []);
});
test('plan access, billing, payOS and RAG stay server-controlled', async (t) => {
  const { pool } = await testDatabase(t);
  await applyMigrations(pool);
  const {
    rows: [admin, u, v],
  } = await pool.query(
    "INSERT INTO account(email,salt,hash,is_admin) VALUES ('admin','s','h',true),('alice','s','h',false),('bob','s','h',false) RETURNING *",
  );
  const keys = { clientId: 'test-client', apiKey: 'test-api-only', checksum: 'test-checksum' };
  let message,
    bad = false;
  const api = saasApi(pool, {
    masterKey: 'dd'.repeat(32),
    keys: { openai: 'synthetic-test-key' },
    transport: async (url, options) => {
      message = JSON.parse(options.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          usage: { total_tokens: 55 },
          choices: [{ message: { content: 'ok' } }],
        }),
      };
    },
    paymentTransport: async (url, options) => {
      const { expiredAt, signature: s, ...req } = JSON.parse(options.body);
      assert.equal(options.headers['x-client-id'], keys.clientId);
      assert.equal(s, signature(req, keys.checksum));
      assert.ok(expiredAt > Date.now() / 1000);
      const data = {
        orderCode: req.orderCode,
        amount: req.amount,
        paymentLinkId: 'link-' + req.orderCode,
        currency: 'VND',
        status: 'PENDING',
        checkoutUrl: 'https://pay.payos.vn/web/test',
      };
      return {
        ok: true,
        json: async () => ({
          data,
          code: '00',
          signature: bad ? 'invalid' : signature(data, keys.checksum),
        }),
      };
    },
  });
  await api.initialize();
  const report = () => api.dashboard(admin, {});
  const set = async (action, fields) =>
    api.update(admin, {
      email: admin.email,
      revision: (await report()).policy.revision,
      ...fields,
      action,
    });
  const buy = (member, p, mode) =>
    api.buy(member, {
      email: member.email,
      plan: p.id,
      days: p.days,
      amount: p.amount,
      name: p.name,
      mode,
    });
  const plus = (await report()).plans[1];
  await assert.rejects(buy(u, plus, 'live'));
  await assert.rejects(set('plan', { ...plus, amount: -1 }));
  await set('service', {
    id: 'openai',
    models: ['mini', 'large'],
    enabled: true,
    useDefault: 'mini',
  });
  await set('plan', {
    ...plus,
    listed: true,
    monthly: 1,
    output_tokens: 750,
    routes: [{ service: 'openai', model: 'large' }],
  });
  await assert.rejects(set('service', { id: 'openai', models: ['mini'], enabled: true }));
  await set('coach', { brand: 'WS Coach', prompt: 'Be concise', enabled: true });
  await set('article', { title: 'Chống đẩy', content: 'unique-source', enabled: true });
  await set('article', { title: 'Chống đẩy', content: 'disabled-source', enabled: false });
  assert.equal((await set('retrieve', { question: 'chong day' })).length, 1);
  await set('payment', { mode: 'demo', minutes: 20 });
  await assert.rejects(buy(u, { ...plus, amount: 1 }, 'demo'));
  const demo = await buy(u, plus, 'demo');
  await assert.rejects(buy(u, plus, 'demo'));
  assert.equal((await api.catalog(v)).orders.length, 0);
  const free = (await api.status(u)).providers[0];
  await set('review', { approve: true, code: demo.orders[0].code });
  await assert.rejects(set('review', { approve: true, code: demo.orders[0].code }));
  const pro = await api.status(u);
  assert.equal(pro.providers[0].model, 'large');
  assert.equal(pro.limit, 30);
  await assert.rejects(api.ask(u.id, 'query', free.id), { status: 409 });
  await api.ask(u.id, 'chong day', pro.providers[0].id);
  assert.equal(message.max_completion_tokens, 750);
  assert.match(message.messages[0].content, /unique-source/);
  assert.doesNotMatch(message.messages[0].content, /disabled-source/);
  await assert.rejects(api.ask(u.id, 'query', pro.providers[0].id), { status: 429 });
  await set('grant', { id: u.id, plan: 'free', days: 1 });
  assert.equal((await api.catalog(u)).current.id, 'free');
  assert.equal((await api.catalog(u)).current.tokens, 55);
  const basic = (await report()).plans[0];
  await set('plan', { ...basic, rpm: 1 });
  await assert.rejects(api.ask(u.id, 'test', free.id), { status: 429 });
  await set('plan', { ...basic, token_cap: 25 });
  await assert.rejects(api.ask(u.id, 'test', free.id), { status: 429 });
  const cfg = { mode: 'live', minutes: 15, origin: 'https://app.example.org' };
  await assert.rejects(set('payment', cfg));
  await set('payment', { ...cfg, ...keys });
  assert.ok(!JSON.stringify(await report()).includes(keys.apiKey));
  bad = true;
  await assert.rejects(buy(v, plus, 'live'), { status: 502 });
  bad = false;
  const order = (await buy(v, plus, 'live')).orders[0];
  await assert.rejects(set('payment', { ...cfg, ...keys }));
  await assert.rejects(set('review', { approve: true, code: order.code }));
  assert.equal(order.state, 'pending');
  assert.equal((await api.catalog(v)).current.id, 'free');
  const valid = {
    orderCode: Number(order.code),
    reference: 'txn1',
    code: '00',
    amount: plus.amount,
    paymentLinkId: 'link-' + order.code,
    currency: 'VND',
  };
  const hook = (fields = {}, sig) => {
    const data = { ...valid, ...fields };
    return api.webhook({
      data,
      success: true,
      code: '00',
      signature: sig ?? signature(data, keys.checksum),
    });
  };
  await assert.rejects(hook({}, '0'.repeat(64)));
  for (const invalid of [{ amount: 2 }, { paymentLinkId: 'other' }, { currency: 'USD' }])
    await assert.rejects(hook(invalid));
  await hook({ orderCode: 123 });
  await hook({ code: '99' });
  assert.equal((await api.catalog(v)).current.id, 'free');
  await Promise.all([hook(), hook()]);
  const { current } = await api.catalog(v);
  assert.equal(current.id, plus.id);
  assert.ok(+new Date(current.until) - Date.now() <= plus.days * 86400000);
  assert.equal((await report()).sales, 1);
  await set('grant', { id: v.id, plan: plus.id, days: 10 });
  assert.ok(+new Date((await api.catalog(v)).current.until) > +new Date(current.until));
  await pool.query("UPDATE account SET plan_until=now()-interval '1 day' WHERE id=$1", [v.id]);
  assert.equal((await api.status(v)).providers[0].model, 'mini');
  const doc = (await report()).articles[0];
  await set('article', { ...doc, enabled: false });
  await set('removeArticle', { id: doc.id });
});
