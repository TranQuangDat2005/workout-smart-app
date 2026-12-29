import {retrieve} from './retrieval.mjs';
import {reserveUsage} from './meter.mjs';
import {
  createHash,
  randomBytes,
  randomUUID,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import {commerce} from "./commerce.mjs";
import { transaction } from "./database.mjs";
import { customProvider } from "./custom-provider.mjs";
import { createManagedAssistant } from "./assistant.mjs";

const fail = (status, message) => {
  throw Object.assign(Error(message), { status });
};
const check = (ok, msg = "Thông tin không hợp lệ.") => {
  if (!ok) fail(400, msg);
};
const limit = (n) => {
  check(
    Number.isSafeInteger(n) && n >= 0 && n <= 1000000,
    "Hạn mức từ 0 đến 1.000.000 lượt.",
  );
  return n;
};
const day = () => new Date().toISOString().slice(0, 10);
const lock = (client) =>
  client.query("SELECT pg_advisory_xact_lock(510244, 2)");
const requireAdmin = (user) => {
  if (!user.is_admin || user.locked)
    fail(403, "Chỉ quản trị viên được phép thực hiện thao tác này.");
};
// Identify the public destination. Limit changes do not invalidate an open chat.
const hostedId = (s, policy) =>
  "hosted-" +
  createHash("sha256")
    .update(JSON.stringify([s.id, s.name, s.endpoint, policy.model]))
    .digest("hex")
    .slice(0, 24);
const aad = (s) => Buffer.from(JSON.stringify([s.id, s.endpoint]));
function seal(secret, service, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret, iv);
  cipher.setAAD(aad(service));
  return Buffer.concat([
    iv,
    cipher.update(key, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function unseal(secret, s) {
  try {
    const buf = Buffer.from(s.sealed, "base64");
    const cipher = createDecipheriv("aes-256-gcm", secret, buf.subarray(0, 12));
    cipher.setAAD(aad(s));
    cipher.setAuthTag(buf.subarray(-16));
    return Buffer.concat([
      cipher.update(buf.subarray(12, -16)),
      cipher.final(),
    ]).toString("utf8");
  } catch {
    fail(
      503,
      "Không mở được khóa dịch vụ. Hãy kiểm tra khóa chủ trên máy chủ.",
    );
  }
}

export function saasApi(db, { keys = {}, masterKey = "", transport, paymentTransport } = {}) {
  const secret = /^[a-f0-9]{64}$/i.test(masterKey)
    ? Buffer.from(masterKey, "hex")
    : null;
  const configured = (s) =>
    Boolean(s.sealed ? secret : !s.endpoint && keys[s.id]?.trim());
  const available = (s) => s.enabled && configured(s);
  const business=commerce(db,{
   lock,available,send:paymentTransport,
   encode:(id,key)=>{check(secret,'Chưa cấu hình khóa chủ.');return seal(secret,id,key)},
   decode:s=>unseal(secret,s)
  });
  async function config(client) {
    const result = await client.query(
      "SELECT p.*, (SELECT json_agg(s ORDER BY id) FROM ai_service s) AS services FROM ai_policy p",
    );
    const { services, ...policy } = result.rows[0];
    const live = services.find(
      (s) =>
        s.id === policy.service &&
        available(s) &&
        s.models.includes(policy.model),
    );
    return { services, policy, live };
  }
  async function initialize() {
    await transaction(db, async (c) => {
      await lock(c);
      const { services, policy } = await config(c);
      if (policy.service || policy.revision !== 1) return;
      const initial = services.find(available);
      if (initial)
        await c.query(
          "UPDATE ai_policy SET service=$1,model=$2,revision=revision+1",
          [initial.id, initial.models[0]],
        );
    });
  }
  async function status(user) {
    const {limit,targets,brand,monthly,usedMonth,member}=await business.access(db,user.id,await config(db));
    const used =
      (
        await db.query(
          "SELECT count FROM assistant_usage WHERE owner=$1 AND day=$2",
          [user.id, day()],
        )
      ).rows[0]?.count ?? 0;
    return {
      managed: true,
      used,
      brand,limit,monthly,usedMonth,plan:member.name,
      providers:targets.map(({provider:s,model})=>({
        id:hostedId(s,{model}),name:brand+' · '+s.name+(s.endpoint?' · '+new URL(s.endpoint).hostname:''),model,configured:true
      })),
    };
  }
  const assistant = createManagedAssistant(
    transport,
    async (owner, providerId, question, basePrompt) =>
      transaction(db, async (c) => {
        await lock(c);
        const cfg=await config(c);
        const {policy}=cfg;
        const {limit,targets,monthly,usedMonth,context,member}=await business.access(c,owner,cfg,question);
        if(!targets.length)fail(503,"Dịch vụ AI chưa sẵn sàng.");
        const picked=targets.find(t=>hostedId(t.provider,t)===providerId);
        if(!picked)fail(409,"Cấu hình AI đã thay đổi. Hãy tải lại trang trước khi gửi.");
        const {provider:live,model}=picked;
        if(monthly!==null&&usedMonth>=monthly)fail(429,'Đã hết lượt AI tháng này.');
        const today = day();
        const { total, used } = (
          await c.query(
            "SELECT COALESCE(SUM(count),0)::int AS total, COALESCE(MAX(count) FILTER (WHERE owner=$1),0) AS used FROM assistant_usage WHERE day=$2",
            [owner, today],
          )
        ).rows[0];
        if (used >= limit)
          fail(
            429,
            "Bạn đã hết lượt AI hôm nay. Hạn mức được đặt lại lúc 00:00 UTC.",
          );
        if (total >= policy.per_day)
          fail(429, "Dịch vụ đã hết lượt AI hôm nay.");
        const outputLimit=member.output_tokens;
        const settle=await reserveUsage(c,db,member,owner,basePrompt+context+question,outputLimit);
        const key = live.sealed ? unseal(secret, live) : keys[live.id].trim();
        await c.query(
          "INSERT INTO assistant_usage(day,owner,count) VALUES($1,$2,1) ON CONFLICT(day,owner) DO UPDATE SET count=assistant_usage.count+1",
          [today, owner],
        );
        return {
          id: live.endpoint ? "custom" : live.id,
          key,
          model,context,outputLimit,settle,
          url: live.endpoint,
        };
      }),
  );
  async function dashboard(user, query) {
    requireAdmin(user);
    const { policy, services } = await config(db);
    const search =
      typeof query.q === "string" ? query.q.trim().slice(0, 254) : "";
    const offset = Number(query.offset ?? 0);
    check(Number.isSafeInteger(offset) && offset >= 0 && offset < 10000000);
    const today = day();
    const { rows: members } = await db.query(
      `SELECT a.id,a.email,a.is_admin,a.locked,a.daily_limit,a.joined_at,a.plan_until,CASE WHEN a.plan_until>now() THEN a.plan_id ELSE 'free' END AS plan_id,COALESCE(u.count,0) AS used
    FROM account a LEFT JOIN assistant_usage u ON u.owner=a.id AND u.day=$1
    WHERE position(lower($2) in lower(a.email))>0 ORDER BY a.id DESC LIMIT 21 OFFSET $3`,
      [today, search, offset],
    );
    const stats = (
      await db.query(
        "SELECT count(*)::int AS members, count(*) FILTER(WHERE locked)::int AS locked FROM account",
      )
    ).rows[0];
    const history = (
      await db.query(
        `SELECT d::date::text AS day,coalesce(sum(u.count),0)::int AS used,count(u.owner)::int AS users
     FROM generate_series($1::date-6,$1::date,'1 day'::interval) d LEFT JOIN assistant_usage u ON u.day=d::date::text GROUP BY d ORDER BY d`,
        [today],
      )
    ).rows;
    return {
      policy,
      stats,
      history,
      members: members.slice(0, 20),
      hasMore: members.length > 20,
      ...await business.report(db),
      canStoreKey: !!secret,
      services: services.map(({ sealed, ...s }) => ({
        ...s,
        configured: configured({ ...s, sealed }),
        keySource: sealed ? "stored" : configured(s) ? "env" : "none",
      })),
    };
  }
  async function testService(user, data) {
    requireAdmin(user);
    const { live, policy } = await config(db);
    if (user.email !== data.email || policy.revision !== data.revision)
      fail(409, "Phiên hoặc cấu hình đã thay đổi. Hãy làm mới.");
    check(live, "Chưa có dịch vụ mặc định.");
    await assistant.ask(
      user.id,
      "Đây là yêu cầu kiểm tra dịch vụ. Chỉ trả lời OK.",
      hostedId(live, policy),
    );
    return { ok: true };
  }
  async function update(user, data) {
    if (data.action === "test") return testService(user, data);
    requireAdmin(user);
    if(data.action==='retrieve'){
      check(typeof data.question==='string'&&data.question.trim()&&data.question.length<=500);
      return retrieve((await db.query('SELECT title,content FROM ws_article WHERE enabled ORDER BY updated_at DESC')).rows,data.question);
    }
    if (data.email !== user.email) fail(409, "Phiên quản trị đã thay đổi.");
    await transaction(db, async (c) => {
      await lock(c);
      const { services, policy } = await config(c);
      const item = services.find((s) => s.id === data.id);
      if (data.action === "member") {
        check(
          Number.isSafeInteger(data.id) && typeof data.locked === "boolean",
        );
        const quota =
          data.daily_limit === null ? null : limit(data.daily_limit);
        const updated = await c.query(
          "UPDATE account SET locked=$1,daily_limit=$2 WHERE id=$3 AND NOT is_admin AND locked=$4 AND daily_limit IS NOT DISTINCT FROM $5::int",
          [data.locked, quota, data.id, data.wasLocked, data.wasLimit],
        );
        if (!updated.rowCount)
          fail(
            409,
            "Không thể sửa quản trị viên hoặc tài khoản vừa thay đổi. Hãy tải lại.",
          );
        if (data.locked)
          await c.query("DELETE FROM session WHERE owner=$1", [data.id]);
        return;
      }
      if (data.revision !== policy.revision)
        fail(409, "Cấu hình đã thay đổi. Hãy tải lại.");
      if (data.action === "limits") {
        await c.query("UPDATE ai_policy SET per_member=$1,per_day=$2", [
          limit(data.per_member),
          limit(data.per_day),
        ]);
      } else if (data.action === "default") {
        check(
          item && available(item) && item.models.includes(data.model),
          "Cần bật dịch vụ, thiết lập khóa và chọn model hợp lệ.",
        );
        await c.query("UPDATE ai_policy SET service=$1,model=$2", [
          item.id,
          data.model,
        ]);
      } else if (data.action === "delete") {
        check(
          item?.endpoint && item.id !== policy.service,
          "Chỉ gỡ được dịch vụ tùy chỉnh không dùng làm mặc định.",
        );
        await c.query("DELETE FROM ai_service WHERE id=$1", [item.id]);
      } else if (data.action === "service") {
        check(!data.id || item);
        check(
          Array.isArray(data.models) &&
            data.models.length > 0 &&
            data.models.length <= 50 &&
            new Set(data.models).size === data.models.length,
          "Nhập từ 1 đến 50 mã model khác nhau.",
        );
        const id = item?.id ?? randomUUID();
        const builtIn = item && !item.endpoint;
        const endpoint = builtIn ? null : data.endpoint;
        const name = builtIn ? item.name : typeof data.name==="string" ? data.name.trim() : "";
        check(data.clearKey===undefined||typeof data.clearKey==='boolean');
        check(data.key===undefined||typeof data.key==='string');
        check(!(data.clearKey&&data.key),'Không thể xóa và thay khóa trong cùng lần lưu.');
        check(
          typeof name === "string" &&
            name.length >= 1 &&
            name.length <= 64 &&
            typeof data.enabled === "boolean",
        );
        for (const model of data.models) {
          check(
            typeof model === "string" &&
              /^[A-Za-z0-9][A-Za-z0-9_.:/@+-]{0,149}$/.test(model),
            "Mã model không hợp lệ.",
          );
          if (!builtIn) customProvider({ url: endpoint, model },true);
          if (id === "gemini")
            check(/^[A-Za-z0-9_.-]+$/.test(model), "Mã Gemini không hợp lệ.");
        }
        let sealed = item?.endpoint === endpoint ? item.sealed : null;
        if (data.clearKey) sealed = null;
        if (data.key) {
          check(secret, "Máy chủ chưa có khóa chủ.");
          check(
            typeof data.key === "string" &&
              /^[\x21-\x7e]{8,512}$/.test(data.key),
            "Khóa API không hợp lệ.",
          );
          sealed = seal(secret, { id, endpoint }, data.key);
        }
        const active = data.enabled && configured({ id, endpoint, sealed });
        if (data.useDefault)
          check(
            active && data.models.includes(data.useDefault),
            "Cần model hợp lệ và khóa để bật mặc định.",
          );
        if (item) {
          await c.query(
            "UPDATE ai_service SET name=$1,endpoint=$2,models=$3,enabled=$4,sealed=$5 WHERE id=$6",
            [name, endpoint, data.models, data.enabled, sealed, id],
          );
        } else {
          check(services.length < 50);
          await c.query(
            "INSERT INTO ai_service(id,name,endpoint,models,enabled,sealed) VALUES($1,$2,$3,$4,$5,$6)",
            [id, name, endpoint, data.models, data.enabled, sealed],
          );
        }
        if (data.useDefault)
          await c.query("UPDATE ai_policy SET service=$1,model=$2", [
            id,
            data.useDefault || data.models[0],
          ]);
        else if (
          policy.service === id &&
          (!active || !data.models.includes(policy.model))
        )
          await c.query("UPDATE ai_policy SET service=NULL,model=NULL");
      } else await business.admin(c,data,user,services);
      if(data.action==='delete'||data.action==='service'){
       const invalid=await c.query(`SELECT p.name FROM ws_plan p CROSS JOIN LATERAL jsonb_array_elements(p.routes) r
        WHERE NOT EXISTS (SELECT 1 FROM ai_service s WHERE s.id=r->>'service' AND (r->>'model')=ANY(s.models)) LIMIT 1`);
       if(invalid.rowCount)fail(409,'Gỡ model khỏi gói '+invalid.rows[0].name+' trước khi xóa.');
      }
      await c.query("UPDATE ai_policy SET revision=revision+1");
    });
    return { ok: true };
  }
  return { initialize, status, ask: assistant.ask, dashboard, update, catalog:business.catalog,buy:business.buy,webhook:business.webhook };
}

export function starterDocuments() {
  const library = [
    ["Squat", "Chân"],
    ["Lunge", "Chân"],
    ["Chống đẩy", "Ngực"],
    ["Glute Bridge", "Mông"],
    ["Superman", "Lưng", "duration"],
    ["Plank", "Bụng", "duration"],
    ["Dead Bug", "Bụng"],
    ["Jumping Jack", "Toàn thân", "duration"],
    ["Side Plank", "Bụng", "duration"],
  ].map(([name, muscleGroup, measureType = "reps"]) => ({
    id: randomUUID(),
    name,
    muscleGroup,
    measureType,
    equipment: "Không dụng cụ",
    source: "custom",
  }));
  const days = [
    "Chủ nhật",
    "Thứ hai",
    "Thứ ba",
    "Thứ tư",
    "Thứ năm",
    "Thứ sáu",
    "Thứ bảy",
  ].map((title, weekday) => ({ title, weekday, exercises: [] }));
  return {
    "workoutsmart.web.schedule.v2": JSON.stringify({
      schemaVersion: 2,
      campaignQueueVersion: 0,
      library,
      exceptions: [],
      campaigns: [],
      defaultWeek: { id: "default-week", name: "Lịch tuần mặc định", days },
    }),
  };
}
