import { profileErrors } from '../../web/src/domain/profileRules.ts';
import { saasApi, starterDocuments } from './saas.mjs';
import { poolFor, transaction } from './database.mjs';
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { isIP } from 'node:net';
import { createWebAssistant } from './assistant.mjs';
import { applyMigrations } from './migrations.mjs';

const derive = promisify(scrypt);
const digest = value => createHash('sha256').update(value).digest('hex');
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const allowed = new Set(['profile.v1','profile-history.v1','schedule.v2','workout-sessions.v1','nutrition.v1','pantry.v1','feature025.foods.v1','feature025.meals.v1','feature025.pantry.v1','feature025.pantry.receipts.v1'].map(k => 'workoutsmart.web.' + k));
const profileKey = 'workoutsmart.web.profile.v1';
function requireProfile(documents) {
  let profile;
  try { profile=JSON.parse(documents[profileKey]??'null'); }
  catch { fail(400,'Hồ sơ không hợp lệ.'); }
  const error=Object.values(profileErrors(profile))[0];
  if(error)fail(400,'Hãy hoàn tất hồ sơ. '+error);
}
const maxBytes = 8 * 1024 * 1024;
// scrypt cost follows the OWASP Password Storage Cheat Sheet. Hashes written by
// 2.5.3 are bare hex made with Node's default cost: they still verify and are
// re-hashed with the current cost on the next successful login.
const currentCost = {N: 1 << 17, r: 8, p: 1};
const costs = new Map([['16384$8$1', {N: 1 << 14, r: 8, p: 1}], ['131072$8$1', currentCost]]);
const hashFormat = /^(?:scrypt\$(\d+\$\d+\$\d+)\$)?([a-f0-9]{128})$/;
const hashFor = (password, salt, cost) => derive(password, salt, 64, {...cost, maxmem: 256 * cost.N * cost.r});
const storedCost = stored => {
  const match = typeof stored === 'string' ? hashFormat.exec(stored) : null;
  return match ? costs.get(match[1] ?? '16384$8$1') ?? null : null;
};
const encodeHash = (cost, hash) => `scrypt$${cost.N}$${cost.r}$${cost.p}$${hash.toString('hex')}`;

async function body(req, limit = maxBytes, webhook = false) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json' || (!webhook && req.headers['x-workout-request'] !== '1')) fail(403, 'Yêu cầu không hợp lệ');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) fail(413, 'Dữ liệu quá lớn');
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString());
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch { /* Invalid JSON */ }
  fail(400, 'JSON không hợp lệ');
}

export async function provisionAdmin(connectionString,email,password){
  if(typeof email!=='string'||!/^\S+@[^\s@]+\.\S+$/.test(email)||email.length>254||password.length<16)throw Error('Email hoặc mật khẩu không hợp lệ');
  const pool=poolFor(connectionString);
  try{
    await applyMigrations(pool);
    const salt=randomBytes(16).toString('hex');
    const encoded=encodeHash(currentCost,await hashFor(password,salt,currentCost));
    const result=await pool.query('INSERT INTO account(email,salt,hash,is_admin) VALUES($1,$2,$3,true) ON CONFLICT(email) DO NOTHING RETURNING id',[email.trim().toLowerCase(),salt,encoded]);
    if(!result.rowCount)throw Error('Địa chỉ đã tồn tại. Hãy dùng địa chỉ mới dành riêng cho quản trị.');
  }finally{await pool.end()}
}

export async function accountApi(connectionString, { secure = true, saas = false, assistantOptions, trustProxy = false, loginLimit = 24 } = {}) {
  const db = poolFor(connectionString);
  const managed=saas?saasApi(db,assistantOptions):null;
  try {
    await applyMigrations(db);
    await managed?.initialize();
  } catch (error) {
    await db.end();
    throw error;
  }
  const attempts = new Map();
  // Every client behind a reverse proxy shares the peer address, so the login
  // limit may follow X-Forwarded-For only when the operator declared that proxy trusted.
  const clientAddress = req => {
    const peer = req.socket.remoteAddress ?? 'unknown';
    if (!trustProxy) return peer;
    const last = String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim();
    return isIP(last) ? last : peer;
  };
  const assistant = createWebAssistant(db,assistantOptions);
  const ttl = 7 * 86400;
  const cookie = (token, age) => 'workout_session=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + (secure ? '; Secure' : '');
  async function handle(req, res) {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Type','application/json; charset=utf-8');
    const send = data => res.end(JSON.stringify(data));
    try {
      const route = req.url;
      const writing = req.method === 'POST';
      if(managed && writing && route==='/api/account/payos-webhook')return send(await managed.webhook(await body(req,16384,true)));
      const isAssistant = route === '/api/account/assistant';
      const credentials = writing && ['/api/account/register','/api/account/login'].includes(route);
      let user, token;
      if (!credentials) {
        // The session is checked before the body is read, so anonymous clients cannot make the server parse uploads.
        token = /(?:^|;\s*)workout_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
        user = token && (await db.query('SELECT a.id,a.email,a.version,a.documents,a.is_admin,a.locked,a.daily_limit FROM account a JOIN session s ON a.id=s.owner WHERE s.token=$1 AND s.expires>$2 AND NOT a.locked',[digest(token),Date.now()])).rows[0];
        if (!user) fail(401,'Vui lòng đăng nhập');
      }
      const adminRoute=route==='/api/account/admin';
      if(adminRoute&&(!managed||!user.is_admin))fail(403,'Chỉ dành cho quản trị viên.');
      const data = writing ? await body(req,(isAssistant || adminRoute || credentials || route==='/api/account/billing') ? 32768 : maxBytes) : {};
      if(managed && route==='/api/account/billing'){
        if(req.method==='GET')return send(await managed.catalog(user));
        if(writing&&data.action==='buy')return send(await managed.buy(user,data));
        fail(400,'Thao tác không hợp lệ.');
      }
      if(adminRoute && writing)return send(data.action==='list'?await managed.dashboard(user,data):await managed.update(user,data));
      if (credentials) {
        const { password } = data;
        const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || typeof password !== 'string' || password.length > 256 || password.length < 12 || (route.endsWith('/register') && !password.trim())) fail(400,'Nhập email hợp lệ và mật khẩu từ 12 đến 256 ký tự, không chỉ gồm khoảng trắng');
        const now = Date.now();
        for (const [ip, entry] of attempts) if (entry.until <= now) attempts.delete(ip);
        const ip = clientAddress(req);
        const entry = attempts.get(ip) ?? { count: 0, until: now + 60000 };
        if (++entry.count > loginLimit) fail(429,'Vui lòng thử lại sau một phút');
        attempts.set(ip, entry);
        const registering = route.endsWith('/register');
        const [account] = (await db.query('SELECT id,salt,hash,locked FROM account WHERE email=$1',[email])).rows;
        // An unknown email derives with the current cost too, so response time does not reveal which emails exist.
        const cost = registering || !account ? currentCost : storedCost(account.hash);
        const salt = registering ? randomBytes(16).toString('hex') : account?.salt ?? 'unregistered';
        const hash = await hashFor(password, salt, cost ?? currentCost);
        if (!registering && (!account || !cost || !timingSafeEqual(hash, Buffer.from(account.hash.slice(-128),'hex')))) {
          fail(401,'Email hoặc mật khẩu chưa đúng');
        }
        if(!registering&&account.locked)fail(403,"Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.");
        const upgrade = !registering && cost !== currentCost
          ? encodeHash(currentCost, await hashFor(password, salt, currentCost)) : null;
        const token = randomBytes(32).toString('hex');
        await transaction(db, async client => {
          let owner = account?.id;
          if (registering) {
            const result = await client.query(
              'INSERT INTO account(email,salt,hash) VALUES($1,$2,$3) ON CONFLICT(email) DO NOTHING RETURNING id',
              [email, salt, encodeHash(currentCost, hash)]);
            if (!result.rowCount) fail(409,'Không thể đăng ký bằng email này');
            owner = result.rows[0].id;
            if(managed) await client.query('UPDATE account SET documents=$1 WHERE id=$2',[starterDocuments(),owner]);
          } else if (upgrade) {
            await client.query('UPDATE account SET hash=$1 WHERE id=$2 AND hash=$3',[upgrade,owner,account.hash]);
          }
          if(!registering&&(await client.query('SELECT locked FROM account WHERE id=$1 FOR UPDATE',[owner])).rows[0].locked)fail(403,'Tài khoản đã bị khóa.');
          await client.query('DELETE FROM session WHERE expires<=$1',[now]);
          await client.query('INSERT INTO session(token,owner,expires) VALUES($1,$2,$3)',[digest(token),owner,now + ttl * 1000]);
        });
        res.setHeader('Set-Cookie',cookie(token,ttl));
        return send({ok:true});
      }
      if (req.method==='GET' && route==='/api/account/ai-status' && managed)return send(await managed.status(user));
      if (isAssistant && writing) {
        if (data.email !== user.email) fail(409,'Tài khoản đã thay đổi. Vui lòng tải lại trang.');
        if(managed){
          if(!user.is_admin)requireProfile(user.documents);
          if(data.apiKey || data.custom)fail(400,'Dịch vụ được quản lý trên máy chủ.');
          const reply=await managed.ask(user.id,data.prompt,data.providerId);
          const {used,limit}=await managed.status(user);
          return send({...reply,used,limit});
        }
        return send(await assistant.ask(user.id,data.prompt,data.providerId,data.apiKey,data.custom));
      }
      if (req.method === 'GET' && route === '/api/account/state') return send({email:user.email,version:user.version,documents:user.documents,...(managed?{admin:user.is_admin,assistant:await managed.status(user)}:{assistant:assistant.status})});
      if (!writing || !['/api/account/logout','/api/account/state'].includes(route)) fail(404,'Không tìm thấy');
      if (data.email !== user.email) fail(409,'Tài khoản đã thay đổi. Vui lòng tải lại trang.');
      if (route.endsWith('/logout')) {
        await db.query('DELETE FROM session WHERE token=$1',[digest(token)]);
        res.setHeader('Set-Cookie',cookie('',0));
        return send({ok:true});
      }
      if (data.version !== user.version) fail(409,'Dữ liệu đã thay đổi trên thiết bị khác. Vui lòng tải lại trang.');
      const changes = data.changes;
      if (!changes || typeof changes !== 'object' || Array.isArray(changes) || !Object.keys(changes).length) fail(400,'Thiếu dữ liệu');
      const documents = user.documents;
      for (const [key,value] of Object.entries(changes)) {
        if (!allowed.has(key) || typeof value !== 'string') fail(400,'Tài liệu không hợp lệ');
        try { JSON.parse(value); } catch { fail(400,'Nội dung không hợp lệ'); }
        documents[key] = value;
      }
      if (Object.hasOwn(changes,profileKey) || (managed && !user.is_admin)) requireProfile(documents);
      const serialized = JSON.stringify(documents);
      if (Buffer.byteLength(serialized) > maxBytes) fail(413,'Dữ liệu tài khoản quá lớn');
      const result = await db.query('UPDATE account SET documents=$1,version=version+1 WHERE id=$2 AND version=$3 AND NOT locked',[serialized,user.id,user.version]);
      if (!result.rowCount) fail(409,'Dữ liệu đã thay đổi. Vui lòng tải lại trang.');
      return send({version:user.version+1});
    } catch (error) {
      res.statusCode = error.status ?? 500;
      return send({error:error.status ? error.message : 'Máy chủ chưa xử lý được yêu cầu'});
    }
  }
  return { handle, close: () => db.end() };
}
