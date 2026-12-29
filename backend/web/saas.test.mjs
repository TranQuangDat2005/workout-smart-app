import { testDatabase } from "./test-database.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { accountApi, provisionAdmin } from "./accounts.mjs";

test("SaaS roles, service key isolation, quota races, sessions and registration", async (t) => {
  const { url, pool } = await testDatabase(t);
  const admin = "owner@test.example",
    email = "member@test.example",
    password = "a long test password",
    key = "only-for-this-test";
  await provisionAdmin(url, admin, password);
  const requests = [];
  const api = await accountApi(url, {
    saas: true,
    assistantOptions: {
      masterKey: "ab".repeat(32),
      transport: async (url, opts) => {
        requests.push({
          url,
          body: JSON.parse(opts.body),
          headers: opts.headers,
        });
        return {
          ok: true,
          status: 200,
          json: async () => ({ choices: [{ message: { content: "ok" } }] }),
        };
      },
    },
  });
  const server = createServer(api.handle);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await api.close();
  });
  const call = (route, data, cookie = "") =>
    fetch(
      "http://127.0.0.1:" + server.address().port + "/api/account/" + route,
      {
        method: data ? "POST" : "GET",
        headers: {
          cookie,
          "Content-Type": "application/json",
          "X-Workout-Request": "1",
        },
        body: JSON.stringify(data),
      },
    );
  async function session(route, email) {
    const res = await call(route, {
      email,
      password,
      admin: true,
      is_admin: true,
    });
    assert.equal(res.status, 200);
    return res.headers.get("set-cookie").split(";")[0];
  }
  const auth = await session("login", admin),
    member = await session("register", email);
  const adminCall = (data) => call("admin", { email: admin, ...data }, auth);
  const list = async () => {
    const response = await adminCall({ action: "list" });
    assert.equal(response.status, 200);
    return response.json();
  };
  const state = async (cookie = member) =>
    (await call("state", undefined, cookie)).json();
  const info = await state();
  assert.equal(info.admin, false);
  const profileKey = "workoutsmart.web.profile.v1";
  assert.equal(info.documents[profileKey], undefined);
  const writeProfile = (p, version = 0) =>
    call(
      "state",
      { email, version, changes: { [profileKey]: JSON.stringify(p) } },
      member,
    );
  const profile = {
    displayName: "Minh",
    age: 28,
    weightKg: 66.5,
    heightCm: 170,
    goalType: "maintain",
    sex: "male",
    activityLevel: "moderate",
    timezone: "Asia/Ho_Chi_Minh",
  };
  assert.equal(
    (
      await call(
        "assistant",
        { email, providerId: "hosted", prompt: "test" },
        member,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await call(
        "state",
        {
          email,
          version: 0,
          changes: { "workoutsmart.web.schedule.v2": "{}" },
        },
        member,
      )
    ).status,
    400,
  );
  for (const invalid of [
    null,
    {},
    "bad",
    { ...profile, age: 15.5 },
    { ...profile, weightKg: null },
    { ...profile, heightCm: "170" },
    { ...profile, sex: "" },
    { ...profile, activityLevel: "???" },
    { ...profile, weightKg: 19.9 },
  ]) {
    assert.equal((await writeProfile(invalid)).status, 400);
  }
  assert.equal((await writeProfile(profile)).status, 200);
  assert.equal(
    (await writeProfile({ ...profile, weightKg: null }, 1)).status,
    400,
  );
  assert.equal((await state()).version, 1);
  assert.deepEqual(JSON.parse((await state()).documents[profileKey]), profile);
  assert.equal(info.assistant.managed, true);
  assert.equal(
    JSON.parse(info.documents["workoutsmart.web.schedule.v2"]).library.length,
    9,
  );
  assert.equal((await state(auth)).admin, true);
  assert.equal((await call("admin", { action: "list" })).status, 401);
  assert.equal((await call("admin", { action: "list" }, member)).status, 403);
  assert.equal(
    (await call("admin", { action: "limits", email, per_member: 999 }, member))
      .status,
    403,
  );
  await assert.rejects(provisionAdmin(url, email, password));
  const catalog=await call('billing',undefined,member);
  assert.equal(catalog.status,200);
  assert.equal((await catalog.json()).mode,'off');
  assert.equal((await call('billing',{action:'buy',email:admin},member)).status,403);
  const unsigned=await fetch('http://127.0.0.1:'+server.address().port+'/api/account/payos-webhook',{
    method:'POST',headers:{'Content-Type':'application/json; charset=utf-8'},body:'{}'
  });
  assert.equal(unsigned.status,400);
  const initial = await list();
  assert.equal(initial.history.length, 7);
  assert.equal(initial.stats.members, 2);
  const set = async (data) =>
    adminCall({ revision: (await list()).policy.revision, ...data });
  const service = {
    action: "service",
    id: "openai",
    models: ["gpt-5-mini", "sample"],
    enabled: true,
    key,
    useDefault: "sample",
  };
  assert.equal((await set({ ...service, clearKey: true })).status, 400);
  assert.equal((await set(service)).status, 200);
  assert.equal(
    (await adminCall({ ...service, revision: initial.policy.revision })).status,
    409,
  );
  const stored = await list();
  assert.equal(stored.policy.model, "sample");
  assert.equal((await set({ action: "test" })).status, 200);
  assert.equal(requests.shift().body.model, "sample");
  assert.equal((await call("admin", { action: "test" }, member)).status, 403);
  assert.ok(!JSON.stringify(stored).includes(key));
  assert.ok(!JSON.stringify(await state()).includes(key));
  assert.ok(
    !(
      await pool.query("SELECT sealed FROM ai_service WHERE id='openai'")
    ).rows[0].sealed.includes(key),
  );
  const old = (await state()).assistant.providers[0].id;
  const ask = (providerId, extra = {}, cookie = member) =>
    call("assistant", { email, providerId, prompt: "Test", ...extra }, cookie);
  assert.equal((await ask(old, { apiKey: key })).status, 400);
  assert.equal((await ask(old, { custom: {} })).status, 400);
  assert.equal(
    (await set({ action: "default", id: "openai", model: "unknown" })).status,
    400,
  );
  assert.equal(
    (await set({ action: "default", id: "openai", model: "gpt-5-mini" }))
      .status,
    200,
  );
  assert.equal((await ask(old)).status, 409);
  assert.equal(
    (await set({ action: "limits", per_member: -1, per_day: 3 })).status,
    400,
  );
  assert.equal(
    (await set({ action: "limits", per_member: 1, per_day: 3 })).status,
    200,
  );
  const id = (await state()).assistant.providers[0].id;
  const concurrent = await Promise.all([ask(id), ask(id)]);
  assert.deepEqual(concurrent.map((x) => x.status).sort(), [200, 429]);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].headers.Authorization, "Bearer " + key);
  assert.equal(requests[0].body.model, "gpt-5-mini");
  const m = stored.members.find((m) => m.email === email);
  const change = {
    action: "member",
    id: m.id,
    locked: false,
    daily_limit: 5,
    wasLocked: false,
    wasLimit: null,
  };
  assert.equal((await set(change)).status, 200);
  assert.equal((await ask(id)).status, 200);
  assert.equal((await ask(id)).status, 429);
  assert.equal((await list()).history.at(-1).used, 3);
  assert.equal(
    (
      await set({
        ...change,
        id: stored.members.find((m) => m.is_admin).id,
        locked: true,
      })
    ).status,
    409,
  );
  assert.equal(
    (await set({ ...change, wasLimit: 5, locked: true })).status,
    200,
  );
  assert.equal((await call("state", undefined, member)).status, 401);
  assert.equal((await call("login", { password, email })).status, 403);
  assert.equal(
    (await set({ ...change, wasLimit: 5, wasLocked: true })).status,
    200,
  );
  await session("login", email);
  const custom = {
    ...service,
    id: undefined,
    name: "Test",
    endpoint: "https://api.example.com/v1/chat/completions",
    useDefault: null,
  };
  assert.equal(
    (await set({ ...custom, endpoint: "http://localhost/chat/completions" }))
      .status,
    400,
  );
  assert.equal((await set(custom)).status, 200);
  const s = (await list()).services.find((s) => s.name === "Test");
  assert.ok(s.configured);
  assert.equal(
    (
      await set({
        ...custom,
        id: s.id,
        key: "",
        endpoint: "https://changed.example.com/v1/chat/completions",
      })
    ).status,
    200,
  );
  assert.equal(
    (await list()).services.find((v) => v.id === s.id).configured,
    false,
  );
  assert.equal((await set({ action: "delete", id: s.id })).status, 200);
  assert.equal(
    (
      await set({
        ...service,
        key: "",
        clearKey: true,
        enabled: false,
        useDefault: null,
      })
    ).status,
    200,
  );
  assert.deepEqual((await state(auth)).assistant.providers, []);
});
