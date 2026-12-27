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

async function body(req, limit = maxBytes) {
  if (req.headers['content-type'] !== 'application/json' || req.headers['x-workout-request'] !== '1') fail(403, 'Yêu cầu không hợp lệ');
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

export async function accountApi(connectionString, { secure = true, assistantOptions, trustProxy = false, loginLimit = 24 } = {}) {
  const db = poolFor(connectionString);
  try {
    await applyMigrations(db);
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
      const isAssistant = route === '/api/account/assistant';
      const credentials = writing && ['/api/account/register','/api/account/login'].includes(route);
      let user, token;
      if (!credentials) {
        // The session is checked before the body is read, so anonymous clients cannot make the server parse uploads.
        token = /(?:^|;\s*)workout_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
        user = token && (await db.query('SELECT a.id,a.email,a.version,a.documents FROM account a JOIN session s ON a.id=s.owner WHERE s.token=$1 AND s.expires>$2',[digest(token),Date.now()])).rows[0];
        if (!user) fail(401,'Vui lòng đăng nhập');
      }
      const data = writing ? await body(req,isAssistant ? 32768 : maxBytes) : {};
      if (credentials) {
        const { password } = data;
        const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || typeof password !== 'string' || password.length > 256 || password.length < 12) fail(400,'Nhập email hợp lệ và mật khẩu từ 12 đến 256 ký tự');
        const now = Date.now();
        for (const [ip, entry] of attempts) if (entry.until <= now) attempts.delete(ip);
        const ip = clientAddress(req);
        const entry = attempts.get(ip) ?? { count: 0, until: now + 60000 };
        if (++entry.count > loginLimit) fail(429,'Vui lòng thử lại sau một phút');
        attempts.set(ip, entry);
        const registering = route.endsWith('/register');
        const [account] = (await db.query('SELECT id,salt,hash FROM account WHERE email=$1',[email])).rows;
        // An unknown email derives with the current cost too, so response time does not reveal which emails exist.
        const cost = registering || !account ? currentCost : storedCost(account.hash);
        const salt = registering ? randomBytes(16).toString('hex') : account?.salt ?? 'unregistered';
        const hash = await hashFor(password, salt, cost ?? currentCost);
        if (!registering && (!account || !cost || !timingSafeEqual(hash, Buffer.from(account.hash.slice(-128),'hex')))) {
          fail(401,'Email hoặc mật khẩu chưa đúng');
        }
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
          } else if (upgrade) {
            await client.query('UPDATE account SET hash=$1 WHERE id=$2 AND hash=$3',[upgrade,owner,account.hash]);
          }
          await client.query('DELETE FROM session WHERE expires<=$1',[now]);
          await client.query('INSERT INTO session(token,owner,expires) VALUES($1,$2,$3)',[digest(token),owner,now + ttl * 1000]);
        });
        res.setHeader('Set-Cookie',cookie(token,ttl));
        return send({ok:true});
      }
      if (isAssistant && writing) {
        if (data.email !== user.email) fail(409,'Tài khoản đã thay đổi. Vui lòng tải lại trang.');
        return send(await assistant.ask(user.id,data.prompt,data.providerId,data.apiKey));
      }
      if (req.method === 'GET' && route === '/api/account/state') return send({email:user.email,version:user.version,documents:user.documents,assistant:assistant.status});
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
      const serialized = JSON.stringify(documents);
      if (Buffer.byteLength(serialized) > maxBytes) fail(413,'Dữ liệu tài khoản quá lớn');
      const result = await db.query('UPDATE account SET documents=$1,version=version+1 WHERE id=$2 AND version=$3',[serialized,user.id,user.version]);
      if (!result.rowCount) fail(409,'Dữ liệu đã thay đổi. Vui lòng tải lại trang.');
      return send({version:user.version+1});
    } catch (error) {
      res.statusCode = error.status ?? 500;
      return send({error:error.status ? error.message : 'Máy chủ chưa xử lý được yêu cầu'});
    }
  }
  return { handle, close: () => db.end() };
}
