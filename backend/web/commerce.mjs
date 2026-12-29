import { randomUUID } from 'node:crypto';
import { transaction } from './database.mjs';
import { paymentLink, verified } from './payos.mjs';
import { coaching } from './retrieval.mjs';
const fail = (status, message) => {
  throw Object.assign(Error(message), { status });
};
function check(condition, message = 'Thông tin không hợp lệ.') {
  if (!condition) fail(400, message);
}
function str(s, size) {
  check(typeof s === 'string' && s.trim() && s.trim().length <= size && !s.includes('\0'));
  return s.trim();
}
function num(n, min, max) {
  check(Number.isSafeInteger(n) && n >= min && n <= max, 'Kiểm tra lại giá trị và giới hạn.');
  return n;
}
const row = async (c, q, params = []) => (await c.query(q, params)).rows[0];
const paymentId = { id: 'payos', endpoint: 'https://api-merchant.payos.vn' };
const orderFields = `o.code,o.label,o.plan,o.days,o.amount,o.mode,o.created_at,o.deadline,o.paid_at,
 CASE WHEN o.state in ('pending','creating') AND o.deadline<=now() THEN 'expired' ELSE o.state END AS state`;

export function commerce(db, { lock, available, encode, decode, send }) {
  const atomic = (fn) =>
    transaction(db, async (c) => {
      await lock(c);
      return fn(c);
    });
  async function access(c, owner, { policy, live, services }, question) {
    const member = await row(
      c,
      `SELECT a.daily_limit,a.locked,a.is_admin,a.plan_until,p.* FROM account a JOIN ws_plan p
   ON p.id=CASE WHEN a.plan_until>now() AND NOT a.is_admin THEN a.plan_id ELSE 'free' END WHERE a.id=$1`,
      [owner],
    );
    if (!member || member.locked) fail(401, 'Phiên không còn hiệu lực.');
    const settings = await row(c, 'SELECT * FROM ws_coach');
    const scope = member.is_admin ? [] : member.routes;
    const targets = scope.length
      ? scope.flatMap(({ service, model }) => {
          const provider = services.find(
            (s) => s.id === service && available(s) && s.models.includes(model),
          );
          return provider ? [{ provider, model }] : [];
        })
      : live
        ? [{ provider: live, model: policy.model }]
        : [];
    const limit =
      member.daily_limit ?? (member.is_admin ? null : member.daily) ?? policy.per_member;
    const monthly = member.is_admin ? null : member.monthly;
    const usedMonth = Number(
      (
        await row(
          c,
          'SELECT coalesce(sum(count),0) AS used FROM assistant_usage WHERE owner=$1 AND day>=$2 AND day<=$3',
          [
            owner,
            new Date().toISOString().slice(0, 7) + '-01',
            new Date().toISOString().slice(0, 10),
          ],
        )
      ).used,
    );
    const docs =
      question && member.rag && settings.enabled
        ? (
            await c.query(
              'SELECT title,content FROM ws_article WHERE enabled ORDER BY updated_at DESC',
            )
          ).rows
        : [];
    return {
      member,
      targets,
      brand: settings.brand,
      limit,
      monthly,
      usedMonth,
      context: question ? coaching(settings, docs, question) : '',
    };
  }
  async function report(c) {
    const plans = (await c.query('SELECT * FROM ws_plan ORDER BY amount,name')).rows;
    const articles = (await c.query('SELECT * FROM ws_article ORDER BY updated_at DESC')).rows;
    const coach = await row(c, 'SELECT * FROM ws_coach');
    const payment = await row(
      c,
      'SELECT mode,origin,minutes,sealed IS NOT NULL AS configured FROM ws_payment',
    );
    const orders = (
      await c.query(
        `SELECT ${orderFields},a.email FROM ws_order o JOIN account a ON a.id=o.owner ORDER BY o.code DESC LIMIT 100`,
      )
    ).rows;
    const totals = await row(
      c,
      `SELECT coalesce(sum(amount),0)::text AS revenue,count(*)::int AS sales FROM ws_order WHERE mode='live' AND state='paid'`,
    );
    return { plans, articles, coach, payment, orders, ...totals };
  }
  async function grant(c, o, actor, ref = null) {
    if (o.state === 'paid') return;
    check(o.state === 'pending', 'Đơn không ở trạng thái chờ.');
    await c.query(
      "UPDATE ws_order SET state='paid', paid_at=now(),actor=$1,reference=$2 WHERE code=$3",
      [actor, ref, o.code],
    );
    await c.query(
      `UPDATE account SET plan_id=$1,plan_until=CASE WHEN $1='free' THEN NULL
    ELSE (CASE WHEN plan_id=$1 AND plan_until>now() THEN plan_until ELSE now() END)+make_interval(days=>$2) END WHERE id=$3 AND NOT is_admin`,
      [o.plan, o.days, o.owner],
    );
  }
  async function admin(c, data, user, services) {
    switch (data.action) {
      case 'plan': {
        const name = str(data.name, 50);
        const id = data.id || randomUUID();
        const free = id === 'free';
        check(!data.id || (await row(c, 'SELECT id FROM ws_plan WHERE id=$1', [id])));
        check(
          !(await row(c, 'SELECT id FROM ws_plan WHERE lower(name)=lower($1) AND id<>$2', [
            name,
            id,
          ])),
          'Tên gói đã tồn tại.',
        );
        const amount = num(data.amount, free ? 0 : 2000, free ? 0 : 100000000);
        check(
          typeof data.listed === 'boolean' &&
            typeof data.rag === 'boolean' &&
            (!free || data.listed),
        );
        check(Array.isArray(data.routes) && data.routes.length <= 50);
        const pairs = new Set();
        const routes = data.routes.map((v) => {
          check(
            v && services.some((s) => s.id === v.service && s.models.includes(v.model)),
            'Model không còn trong danh sách.',
          );
          const pair = v.service + '|' + v.model;
          check(!pairs.has(pair));
          pairs.add(pair);
          return { service: v.service, model: v.model };
        });
        await c.query(
          `INSERT INTO ws_plan(id,name,amount,days,daily,monthly,output_tokens,listed,rag,routes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
   ON CONFLICT(id) DO UPDATE SET name=$2,amount=$3,days=$4,daily=$5,monthly=$6,output_tokens=$7,listed=$8,rag=$9,routes=$10`,
          [
            id,
            name,
            amount,
            num(data.days, 1, 3660),
            data.daily === null ? null : num(data.daily, 0, 1000000),
            data.monthly === null ? null : num(data.monthly, 0, 10000000),
            num(data.output_tokens, 64, 8192),
            data.listed,
            data.rag,
            JSON.stringify(routes),
          ],
        );
        await c.query('UPDATE ws_plan SET rpm=$2,token_cap=$3 WHERE id=$1', [
          id,
          data.rpm == null ? null : num(data.rpm, 0, 10000),
          data.token_cap == null ? null : num(data.token_cap, 0, 1000000000),
        ]);
        break;
      }
      case 'coach':
        check(
          typeof data.enabled === 'boolean' &&
            typeof data.prompt === 'string' &&
            data.prompt.length <= 2400,
        );
        await c.query('UPDATE ws_coach SET brand=$1,prompt=$2,enabled=$3', [
          str(data.brand, 64),
          data.prompt.trim(),
          data.enabled,
        ]);
        break;
      case 'article': {
        check(typeof data.enabled === 'boolean');
        if (data.id)
          check(
            (
              await c.query(
                'UPDATE ws_article SET title=$1,content=$2,enabled=$3,updated_at=now() WHERE id::text=$4',
                [str(data.title, 100), str(data.content, 6000), data.enabled, data.id],
              )
            ).rowCount,
          );
        else {
          check(
            (await row(c, 'SELECT count(*)::int AS n FROM ws_article')).n < 100,
            'Tối đa 100 tài liệu.',
          );
          await c.query('INSERT INTO ws_article(id,title,content,enabled) VALUES($1,$2,$3,$4)', [
            randomUUID(),
            str(data.title, 100),
            str(data.content, 6000),
            data.enabled,
          ]);
        }
        break;
      }
      case 'removeArticle':
        check((await c.query('DELETE FROM ws_article WHERE id::text=$1', [data.id])).rowCount);
        break;
      case 'payment': {
        check(['off', 'demo', 'live'].includes(data.mode));
        let origin = '';
        if (data.origin) {
          try {
            const url = new URL(data.origin);
            if (
              url.protocol === 'https:' &&
              url.pathname === '/' &&
              !url.username &&
              !url.password &&
              !url.search &&
              !url.hash &&
              url.hostname.includes('.') &&
              url.href.length < 300
            )
              origin = url.origin;
          } catch {
            /* validated below */
          }
          check(origin, 'Nhập địa chỉ HTTPS gốc của WorkoutSmart.');
        }
        let { sealed } = await row(c, 'SELECT sealed FROM ws_payment');
        if (data.clientId || data.apiKey || data.checksum || data.clear) {
          check(
            !(await row(
              c,
              "SELECT 1 FROM ws_order WHERE mode='live' AND state IN ('creating','pending') AND deadline>now()",
            )),
            'Chờ hết hạn các đơn đang thu trước khi thay khóa.',
          );
          if (data.clear) {
            check(!data.clientId && !data.apiKey && !data.checksum && data.mode !== 'live');
            sealed = null;
          } else {
            const { clientId, apiKey, checksum } = data;
            check(
              [clientId, apiKey, checksum].every(
                (v) => typeof v === 'string' && /^[\x21-\x7E]{8,256}$/.test(v),
              ),
              'Cần nhập đủ bộ ba khóa payOS.',
            );
            sealed = encode(paymentId, JSON.stringify({ clientId, apiKey, checksum }));
          }
        }
        check(
          data.mode !== 'live' || (origin && sealed),
          'Cần tên miền HTTPS và bộ khóa để bật thu tiền thật.',
        );
        await c.query('UPDATE ws_payment SET mode=$1,origin=$2,minutes=$3,sealed=$4', [
          data.mode,
          origin,
          num(data.minutes, 5, 1440),
          sealed,
        ]);
        break;
      }
      case 'grant': {
        const account = await row(
          c,
          'SELECT id FROM account WHERE id=$1 AND NOT is_admin AND NOT locked',
          [num(data.id, 1, 2147483647)],
        );
        check(account, 'Không thể cấp gói cho tài khoản này.');
        check(
          !(await row(
            c,
            "SELECT 1 FROM ws_order WHERE owner=$1 AND state IN ('creating','pending') AND deadline>now()",
            [account.id],
          )),
          'Tài khoản có đơn đang chờ. Hãy xử lý đơn trước khi đổi gói.',
        );
        const o = await row(
          c,
          `INSERT INTO ws_order(owner,plan,label,amount,days,mode,state,deadline)
   SELECT $1,id,name,0,$2,'grant','pending',now() FROM ws_plan WHERE id=$3 RETURNING *`,
          [account.id, num(data.days, 1, 3660), data.plan],
        );
        check(o);
        await grant(c, o, user.id);
        break;
      }
      case 'review': {
        const o = await row(
          c,
          "SELECT * FROM ws_order WHERE code=$1 AND mode='demo' AND state='pending' AND deadline>now()",
          [str(data.code, 16)],
        );
        check(o && typeof data.approve === 'boolean', 'Đơn thử không còn chờ xử lý.');
        if (data.approve) {
          check(
            (await row(c, 'SELECT mode FROM ws_payment')).mode === 'demo',
            'Chỉ duyệt đơn thử khi ở chế độ thử.',
          );
          await grant(c, o, user.id);
        } else
          await c.query("UPDATE ws_order SET state='cancelled',actor=$1 WHERE code=$2", [
            user.id,
            o.code,
          ]);
        break;
      }
      default:
        fail(400, 'Thao tác không hợp lệ.');
    }
  }
  async function catalog(user) {
    const current = await row(
      db,
      `SELECT p.name,p.id,(SELECT tokens::float8 FROM ws_meter WHERE owner=a.id AND month=to_char(now() AT TIME ZONE 'UTC','YYYY-MM')) AS tokens,p.token_cap,CASE WHEN p.id<>'free' THEN a.plan_until END AS until FROM account a JOIN ws_plan p ON p.id=CASE WHEN a.plan_until>now() THEN a.plan_id ELSE 'free' END WHERE a.id=$1`,
      [user.id],
    );
    const plans = (
      await db.query(
        'SELECT id,name,amount,days,coalesce(daily,per_member) AS daily,monthly,rpm,token_cap,output_tokens,rag FROM ws_plan CROSS JOIN ai_policy WHERE listed ORDER BY amount,name',
      )
    ).rows;
    const orders = (
      await db.query(
        `SELECT ${orderFields},CASE WHEN o.state='pending' AND o.deadline>now() THEN checkout END AS checkout FROM ws_order o WHERE o.owner=$1 ORDER BY code DESC LIMIT 10`,
        [user.id],
      )
    ).rows;
    const { mode } = await row(db, 'SELECT mode FROM ws_payment');
    return { current, plans, orders, mode };
  }
  async function buy(user, data) {
    if (user.email !== data.email || user.is_admin)
      fail(403, 'Hãy dùng tài khoản thành viên đang đăng nhập.');
    const { order, payment } = await atomic(async (c) => {
      const payment = await row(c, 'SELECT * FROM ws_payment');
      check(
        payment.mode !== 'off' && payment.mode === data.mode,
        'Kênh thanh toán đã thay đổi. Hãy làm mới.',
      );
      const p = await row(c, 'SELECT * FROM ws_plan WHERE id=$1 AND listed AND amount>0', [
        str(data.plan, 64),
      ]);
      check(
        p && data.amount === p.amount && data.days === p.days && data.name === p.name,
        'Gói đã thay đổi. Hãy kiểm tra lại giá và thời hạn.',
      );
      const member = await row(
        c,
        'SELECT id FROM account WHERE id=$1 AND NOT locked AND (plan_until IS NULL OR plan_until<=now() OR plan_id=$2)',
        [user.id, p.id],
      );
      check(member, 'Vui lòng gia hạn gói hiện tại hoặc chờ hết hạn trước khi đổi gói.');
      const current = await row(
        c,
        "SELECT code FROM ws_order WHERE owner=$1 AND deadline>now() AND state IN ('creating','pending')",
        [user.id],
      );
      check(!current, 'Bạn có đơn đang chờ. Hãy làm mới để xem đơn.');
      const order = await row(
        c,
        `INSERT INTO ws_order(owner,plan,label,amount,days,mode,state,deadline)
    VALUES($1,$2,$3,$4,$5,$6,$7,now()+make_interval(mins=>$8)) RETURNING *`,
        [
          user.id,
          p.id,
          p.name,
          p.amount,
          p.days,
          payment.mode,
          payment.mode === 'demo' ? 'pending' : 'creating',
          payment.minutes,
        ],
      );
      return { order, payment };
    });
    if (payment.mode === 'live') {
      try {
        const link = await paymentLink(
          order,
          payment.origin,
          JSON.parse(decode({ ...paymentId, sealed: payment.sealed })),
          send,
        );
        await db.query(
          "UPDATE ws_order SET state='pending',link_id=$1,checkout=$2 WHERE code=$3 AND state='creating'",
          [link.id, link.url, order.code],
        );
      } catch (err) {
        await db.query("UPDATE ws_order SET state='failed' WHERE code=$1 AND state='creating'", [
          order.code,
        ]);
        throw err;
      }
    }
    return catalog(user);
  }
  async function webhook(payload) {
    return atomic(async (c) => {
      const pay = await row(c, 'SELECT sealed FROM ws_payment');
      check(pay.sealed, 'Chưa cấu hình kênh thanh toán.');
      const data = verified(payload, JSON.parse(decode({ ...paymentId, ...pay })).checksum);
      if (payload.success !== true || payload.code !== '00' || data.code !== '00')
        return { ok: true };
      if (data.orderCode === 123) return { ok: true }; // payOS confirmation sample; local codes start at 10000001
      const o = await row(c, "SELECT * FROM ws_order WHERE code=$1 AND mode='live' FOR UPDATE", [
        num(data.orderCode, 10000001, Number.MAX_SAFE_INTEGER),
      ]);
      check(
        o &&
          o.link_id &&
          o.link_id === data.paymentLinkId &&
          data.amount === o.amount &&
          data.currency === 'VND',
        'Thông tin thanh toán không khớp.',
      );
      if (o.state === 'paid') return { ok: true };
      const ref = str(data.reference, 128);
      check(
        !(await row(c, 'SELECT code FROM ws_order WHERE reference=$1', [ref])),
        'Mã giao dịch đã được sử dụng.',
      );
      await grant(c, o, null, ref);
      return { ok: true };
    });
  }
  return { admin, report, access, catalog, buy, webhook };
}
