import { useState } from 'react';
import type { Mode, Report, Save } from './types';
import ValidatedForm from '../components/ValidatedForm';
import { dateText, money, modes, stateNames } from './billingFormat';

export default function Payments({
  data,
  save,
  busy,
}: {
  data: Report;
  save: Save;
  busy: boolean;
}) {
  const cfg = data.payment;
  const [mode, choose] = useState<Mode>(cfg.mode);
  const [origin, url] = useState(cfg.origin);
  const [clear, reset] = useState(false);
  const [q, search] = useState('');
  const orders = data.orders.filter((o) =>
    (o.code + ' ' + o.email).includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <div className="saas-stats">
        <article>
          <span>Doanh thu payOS</span>
          <b>{money(data.revenue)}</b>
          <small>{data.sales} đơn thu thật đã xác nhận</small>
        </article>
        <article>
          <span>Kênh hiện tại</span>
          <b>{modes[cfg.mode]}</b>
          <small>{cfg.configured ? 'Đã lưu bộ khóa' : 'Chưa lưu khóa payOS'}</small>
        </article>
        <article>
          <span>Hiệu lực liên kết</span>
          <b>{cfg.minutes} phút</b>
          <small>Tính từ khi tạo đơn</small>
        </article>
      </div>
      <div className="ws-columns">
        <article>
          <h2>Giao dịch gần đây</h2>
          <p>100 đơn gần nhất. Đơn thử và cấp thủ công không cộng vào doanh thu.</p>
          <input
            type="search"
            aria-label="Tìm đơn hàng"
            placeholder="Email hoặc mã đơn"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {!orders.length && <div className="ws-empty">Chưa có giao dịch phù hợp.</div>}
          {orders.map((o) => (
            <div key={o.code} className="ws-item">
              <div>
                <strong>
                  {o.label} · {money(o.amount)}
                </strong>
                <small>{o.email}</small>
                <small>
                  #{o.code} · {dateText(o.created_at)}
                </small>
                <small>
                  {modes[o.mode]} ·{' '}
                  {o.mode === 'demo' && o.state === 'pending' ? 'Chờ duyệt' : stateNames[o.state]}
                </small>
              </div>
              {o.mode === 'demo' && o.state === 'pending' && (
                <>
                  <button
                    disabled={busy}
                    onClick={() => void save({ action: 'review', code: o.code, approve: false })}
                  >
                    Hủy đơn
                  </button>
                  <button
                    className="accent"
                    disabled={busy || cfg.mode !== 'demo'}
                    onClick={() => {
                      if (
                        confirm(
                          'Cấp quyền dùng ' +
                            o.label +
                            ' trong ' +
                            o.days +
                            ' ngày cho ' +
                            o.email +
                            '? Đây là đơn thử, không thu tiền.',
                        )
                      )
                        void save({ action: 'review', code: o.code, approve: true });
                    }}
                  >
                    Duyệt thử
                  </button>
                </>
              )}
            </div>
          ))}
        </article>
        <article>
          <h2>Cài đặt thanh toán</h2>
          <ValidatedForm
            autoComplete="off"
            check={(f) => {
              const fields = ['clientId', 'apiKey', 'checksum'];
              if (!clear && fields.some((k) => f.get(k))) {
                const bad = fields.find(
                  (k) => !/^[\x21-\x7E]{8,256}$/.test(String(f.get(k) ?? '')),
                );
                if (bad)
                  return {
                    name: bad,
                    message: 'Khi đổi kênh cần nhập đủ cả ba khóa, không chứa khoảng trắng.',
                  };
              }
            }}
            onSubmit={async (e) => {
              const form = e.currentTarget;
              const f = new FormData(form);
              if (
                mode === 'live' &&
                !confirm(
                  'Bật thu tiền thật qua payOS? Hãy xác nhận đúng tài khoản nhận tiền và webhook trước khi tiếp tục.',
                )
              )
                return;
              if (
                await save({
                  action: 'payment',
                  mode,
                  origin: origin.trim(),
                  minutes: Number(f.get('minutes')),
                  clientId: f.get('clientId'),
                  apiKey: f.get('apiKey'),
                  checksum: f.get('checksum'),
                  clear,
                })
              ) {
                form
                  .querySelectorAll('input[type=password]')
                  .forEach((i) => ((i as HTMLInputElement).value = ''));
                reset(false);
              }
            }}
          >
            <label>
              Kênh thanh toán
              <select
                value={mode}
                onChange={(e) => {
                  choose(e.target.value as Mode);
                  reset(false);
                }}
              >
                <option value="off">Tắt nhận đơn</option>
                <option value="demo">Thử nghiệm · không thu tiền</option>
                <option value="live">payOS · thu tiền thật</option>
              </select>
            </label>
            <small>
              {mode === 'demo'
                ? 'Chỉ Admin có thể duyệt đơn thử. Gói được kích hoạt thật trên máy này.'
                : mode === 'off'
                  ? 'Thành viên vẫn xem được bảng giá.'
                  : 'Tài khoản nhận tiền được liên kết tại payOS. Mỗi lần mua dùng một liên kết thanh toán.'}
            </small>
            <label>
              Thời hạn đơn (phút)
              <input
                type="number"
                required
                min={5}
                max={1440}
                name="minutes"
                defaultValue={cfg.minutes}
              />
            </label>
            <details open={mode === 'live'}>
              <summary>Kết nối payOS</summary>
              <label>
                Địa chỉ web công khai
                <input
                  type="url"
                  value={origin}
                  required={mode === 'live'}
                  onChange={(e) => url(e.target.value)}
                  maxLength={290}
                  placeholder="https://fit.example.com"
                />
              </label>
              <small>Đăng ký URL webhook này trong kênh payOS sau khi lưu khóa.</small>
              <code>
                {(origin.trim().replace(/\/$/, '') || 'https://fit.example.com') +
                  '/api/account/payos-webhook'}
              </code>
              {cfg.configured && <small>Để trống cả ba trường để giữ khóa đã lưu.</small>}
              {(['clientId', 'apiKey', 'checksum'] as const).map((k, i) => (
                <label key={k}>
                  {['Client ID', 'API Key', 'Checksum Key'][i]}
                  <input
                    name={k}
                    key={String(clear)}
                    type="password"
                    disabled={clear || !data.canStoreKey}
                    required={mode === 'live' && !cfg.configured}
                    minLength={8}
                    maxLength={256}
                    autoComplete="new-password"
                  />
                </label>
              ))}
              {!data.canStoreKey && (
                <small>Máy chủ chưa có khóa chủ để lưu thông tin kết nối.</small>
              )}
              {cfg.configured && mode !== 'live' && (
                <label className="saas-check">
                  <input
                    type="checkbox"
                    checked={clear}
                    onChange={(e) => reset(e.target.checked)}
                  />
                  Xóa khóa khi lưu
                </label>
              )}
            </details>
            <button className="accent" disabled={busy}>
              Lưu thanh toán
            </button>
          </ValidatedForm>
        </article>
      </div>
    </>
  );
}
