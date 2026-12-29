import useDrawer from '../components/useDrawer';
import ValidatedForm from '../components/ValidatedForm';
import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from '../account/storage';
import Icon from '../components/MaterialIcon';
import Providers from './Providers';
import type { Member, Report, Save } from './types';
import './admin.css';
import Plans, { Grant } from './Plans';
import Knowledge from './Knowledge';
import Payments from './Payments';
import './commerce.css';
import './studio.css';

const pages = [
  ['Tổng quan', 'bar_chart'],
  ['Thành viên', 'person'],
  ['Dịch vụ AI', 'auto_awesome'],
  ['Hạn mức', 'settings'],
  ['Gói dịch vụ', 'inventory_2'],
  ['Kho kiến thức', 'fact_check'],
  ['Thanh toán', 'shopping_bag'],
] as const;
export default function Admin({
  email,
  logout,
  error: sessionError,
}: {
  email: string;
  logout: () => void;
  error: string;
}) {
  const { menuOpen, collapsed, wide, trigger, sidebarRef, dismiss } =
    useDrawer('(min-width: 981px)');
  const [tab, tabTo] = useState(0),
    [data, set] = useState<Report>(),
    [error, fail] = useState(''),
    [notice, tell] = useState(''),
    [busy, wait] = useState(false);
  const [query, search] = useState(''),
    [offset, move] = useState(0);
  const seq = useRef(0);
  const invalidate = () => {
    seq.current += 1;
  };
  const refresh = useCallback(async () => {
    const id = ++seq.current;
    try {
      const response = await request<Report>('admin', { action: 'list', q: query, offset });
      if (id === seq.current) {
        set(response);
        fail('');
      }
    } catch (e) {
      if (id === seq.current) fail((e as Error).message);
    }
  }, [query, offset]);
  useEffect(() => {
    const timer = setTimeout(() => void refresh(), query ? 220 : 0);
    return () => {
      clearTimeout(timer);
      invalidate();
    };
  }, [refresh, query]);
  function open(n: number) {
    tabTo(n);
    search('');
    move(0);
    tell('');
    fail('');
    window.scrollTo(0, 0);
  }
  const save: Save = async (value) => {
    if (
      value.action === 'limits' &&
      value.per_day === 0 &&
      data?.policy.per_day !== 0 &&
      !confirm('Tắt AI cho toàn bộ dịch vụ, kể cả tài khoản có hạn mức riêng?')
    )
      return false;
    if (busy) return false;
    wait(true);
    fail('');
    tell('');
    try {
      await request('admin', { ...value, email, revision: data?.policy.revision });
      await refresh();
      tell(value.action === 'test' ? 'Đã nhận phản hồi từ model mặc định.' : 'Đã lưu thay đổi');
      return true;
    } catch (e) {
      fail((e as Error).message);
      requestAnimationFrame(() =>
        document.querySelector('.saas-alert')?.scrollIntoView?.({ block: 'nearest' }),
      );
      return false;
    } finally {
      wait(false);
    }
  };
  const today = data?.history[data.history.length - 1];
  const service = data?.services.find((s) => s.id === data.policy.service);
  return (
    <div className={wide && collapsed ? 'saas nav-collapsed' : 'saas'}>
      {menuOpen && <div className="admin-shade" aria-hidden="true" onClick={dismiss} />}
      <aside
        id="admin-navigation"
        className={menuOpen ? 'open' : ''}
        ref={sidebarRef}
        aria-label="Điều hướng quản trị"
      >
        <div className="saas-brand">
          <i>
            <Icon name="bolt" />
          </i>
          WorkoutSmart
          {menuOpen && (
            <button aria-label="Đóng điều hướng" className="admin-toggle" onClick={dismiss}>
              <Icon name="close" />
            </button>
          )}
        </div>
        <small>QUẢN TRỊ</small>
        <nav aria-label="Quản trị">
          {pages.map(([title, icon], i) => (
            <button
              key={i}
              aria-current={tab === i ? 'page' : undefined}
              disabled={busy}
              onClick={() => {
                if (menuOpen) dismiss();
                open(i);
              }}
            >
              <Icon name={icon} />
              {title}
            </button>
          ))}
        </nav>
        <footer>
          <button
            disabled={busy}
            onClick={() => {
              if (menuOpen) dismiss();
              tell('');
              void refresh();
            }}
          >
            <Icon name="history" />
            Làm mới
          </button>
          <button
            onClick={() => {
              location.hash = '';
              location.reload();
            }}
          >
            <Icon name="arrow_back" />
            Về ứng dụng
          </button>
          <span>{email}</span>
          <button onClick={logout}>Đăng xuất</button>
        </footer>
      </aside>
      <main>
        <header>
          <button {...trigger} className="admin-toggle" aria-controls="admin-navigation">
            <Icon name="menu" />
          </button>
          <div>
            <small>WORKOUTSMART / QUẢN TRỊ</small>
            <h1>{pages[tab][0]}</h1>
          </div>
        </header>
        {error || sessionError ? (
          <p className="saas-alert" role="alert">
            {error || sessionError}
          </p>
        ) : notice ? (
          <p className="saas-ok" role="status">
            {notice}
          </p>
        ) : null}
        {!data ? (
          <p>{error ? 'Hãy thử làm mới.' : 'Đang tải…'}</p>
        ) : (
          <>
            {tab === 0 && today && (
              <>
                <div className="saas-stats">
                  <article>
                    <span>
                      <Icon name="person" />
                      Tài khoản
                    </span>
                    <b>{data.stats.members}</b>
                    <small>{data.stats.locked} bị khóa</small>
                  </article>
                  <article>
                    <span>
                      <Icon name="auto_awesome" />
                      Lượt AI hôm nay
                    </span>
                    <b>
                      {today.used} <em>/ {data.policy.per_day}</em>
                    </b>
                    <small>{today.users} tài khoản đã dùng</small>
                  </article>
                  <article>
                    <span>
                      <Icon name="fact_check" />
                      Hạn mức mặc định
                    </span>
                    <b>{data.policy.per_member}</b>
                    <small>lượt / người / ngày</small>
                  </article>
                </div>
                <div className="saas-split">
                  <article>
                    <h2>Lượt dùng AI</h2>
                    <small>7 ngày gần nhất · UTC</small>
                    <div className="saas-chart">
                      {data.history.map((row) => (
                        <div key={row.day}>
                          <strong>{row.used}</strong>
                          <i
                            style={{
                              height: Math.max(
                                2,
                                (112 * row.used) / Math.max(1, ...data.history.map((r) => r.used)),
                              ),
                            }}
                          />
                          <small>{row.day.slice(8) + '/' + row.day.slice(5, 7)}</small>
                        </div>
                      ))}
                    </div>
                  </article>
                  <article className="saas-live">
                    <span>
                      <Icon name="auto_awesome" />
                      AI cho thành viên
                    </span>
                    <h2>{service?.configured && service.enabled ? service.name : 'Chưa bật AI'}</h2>
                    <p>
                      {service?.configured
                        ? data.policy.model
                        : 'Chọn nhà cung cấp, nhập khóa và đặt model mặc định để thành viên dùng ngay.'}
                    </p>
                    <button className="accent" onClick={() => open(2)}>
                      {service?.configured ? 'Quản lý dịch vụ' : 'Thiết lập AI'}
                      <Icon name="chevron_right" />
                    </button>
                  </article>
                </div>
              </>
            )}
            {tab < 2 && (
              <article className="saas-members">
                <div className="saas-heading">
                  <h2>{tab === 0 ? 'Tài khoản mới' : 'Danh sách tài khoản'}</h2>
                  {tab === 0 ? (
                    <button onClick={() => open(1)}>
                      Xem tất cả <Icon name="chevron_right" />
                    </button>
                  ) : (
                    <input
                      type="search"
                      aria-label="Tìm theo email"
                      placeholder="Tìm theo email"
                      maxLength={254}
                      value={query}
                      onChange={(e) => {
                        search(e.target.value);
                        move(0);
                      }}
                    />
                  )}
                </div>
                {!data.members.length && <p>Không tìm thấy tài khoản.</p>}
                {data.members.slice(0, tab === 0 ? 4 : 20).map((m) => (
                  <MemberRow
                    plans={data.plans}
                    key={(m.plan_until ?? '') + m.id + ':' + m.daily_limit + ':' + m.locked}
                    member={m}
                    save={save}
                    busy={busy}
                    limit={
                      data.plans?.find((p) => p.id === m.plan_id)?.daily ?? data.policy.per_member
                    }
                  />
                ))}
                {tab === 1 && (offset > 0 || data.hasMore) && (
                  <div className="saas-heading">
                    <button disabled={busy || !offset} onClick={() => move(offset - 20)}>
                      Trang trước
                    </button>
                    <span>{1 + offset / 20}</span>
                    <button disabled={busy || !data.hasMore} onClick={() => move(offset + 20)}>
                      Trang sau
                    </button>
                  </div>
                )}
              </article>
            )}
            {tab === 4 && <Plans key={data.policy.revision} data={data} save={save} busy={busy} />}
            {tab === 5 && <Knowledge data={data} save={save} busy={busy} />}
            {tab === 6 && (
              <Payments key={data.policy.revision} data={data} save={save} busy={busy} />
            )}
            {tab === 2 && <Providers report={data} save={save} busy={busy} />}
            {tab === 3 && (
              <article className="saas-limits">
                <h2>Giới hạn AI mỗi ngày</h2>
                <p>
                  Đặt lại lúc 00:00 UTC (07:00 giờ Việt Nam). Mỗi yêu cầu đã chuyển tới nhà cung cấp
                  tính một lượt, kể cả khi dịch vụ báo lỗi.
                </p>
                <ValidatedForm
                  key={data.policy.revision}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void save({
                      action: 'limits',
                      per_member: Number(f.get('member')),
                      per_day: Number(f.get('day')),
                    });
                  }}
                >
                  <label>
                    Mặc định cho mỗi người
                    <input
                      type="text"
                      inputMode="numeric"
                      data-decimals="0"
                      required
                      min={0}
                      max={1000000}
                      name="member"
                      defaultValue={data.policy.per_member}
                    />
                  </label>
                  <label>
                    Tổng lượt toàn dịch vụ
                    <input
                      type="text"
                      inputMode="numeric"
                      data-decimals="0"
                      required
                      min={0}
                      max={1000000}
                      name="day"
                      defaultValue={data.policy.per_day}
                    />
                  </label>
                  <small>
                    Nhập số nguyên từ 0 đến 1.000.000. Tổng bằng 0 sẽ tắt AI cho tất cả. Hạn mức
                    riêng của từng người có thể chỉnh trong Thành viên. Tổng lượt luôn được áp dụng.
                  </small>
                  <button className="accent" disabled={busy}>
                    Lưu hạn mức
                  </button>
                </ValidatedForm>
              </article>
            )}
          </>
        )}
      </main>
    </div>
  );
}
function MemberRow({
  member: m,
  plans,
  save,
  busy,
  limit,
}: {
  member: Member;
  plans: Report['plans'];
  save: Save;
  busy: boolean;
  limit: number;
}) {
  const [editing, edit] = useState(false);
  const change = (locked: boolean, daily_limit: number | null) =>
    save({
      action: 'member',
      id: m.id,
      daily_limit,
      locked,
      wasLocked: m.locked,
      wasLimit: m.daily_limit,
    });
  return (
    <section>
      <div className="saas-row">
        <i>{m.email.charAt(0).toUpperCase()}</i>
        <div>
          <strong>{m.email}</strong>
          <small>
            {m.is_admin ? 'Quản trị viên' : m.locked ? 'Đã khóa' : 'Thành viên'}
            {!m.is_admin && plans && ' · ' + plans.find((p) => p.id === m.plan_id)?.name}
            {m.joined_at ? ' · ' + new Date(m.joined_at).toLocaleDateString('vi-VN') : ''}
          </small>
        </div>
        <span>
          {m.used} / {m.daily_limit ?? limit} lượt{m.daily_limit !== null ? ' · riêng' : ''}
        </span>
        {!m.is_admin && (
          <button disabled={busy} onClick={() => edit(!editing)}>
            {editing ? 'Đóng' : 'Quản lý'}
          </button>
        )}
      </div>
      {editing && (
        <ValidatedForm
          className="saas-inline"
          onSubmit={(e) => {
            e.preventDefault();
            const n = new FormData(e.currentTarget).get('limit');
            void change(m.locked, n === '' ? null : Number(n)).then((ok) => ok && edit(false));
          }}
        >
          <label>
            Hạn mức riêng mỗi ngày
            <input
              type="text"
              inputMode="numeric"
              data-decimals="0"
              min={0}
              max={1000000}
              name="limit"
              defaultValue={m.daily_limit ?? ''}
              placeholder={'Mặc định · ' + limit}
            />
          </label>
          <button className="accent" disabled={busy}>
            Lưu
          </button>
          <button
            className={m.locked ? '' : 'warn'}
            type="button"
            disabled={busy}
            onClick={() => {
              if (m.locked || confirm('Khóa ' + m.email + ' và đăng xuất mọi phiên?'))
                void change(!m.locked, m.daily_limit);
            }}
          >
            {m.locked ? 'Mở khóa' : 'Khóa tài khoản'}
          </button>
          <small>Để trống để dùng mặc định. Nhập 0 để tắt AI cho tài khoản này.</small>
        </ValidatedForm>
      )}
      {editing && plans && <Grant m={m} plans={plans} save={save} busy={busy} />}
    </section>
  );
}
