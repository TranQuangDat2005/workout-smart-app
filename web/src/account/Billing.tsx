import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { request, updateManagedStatus } from './storage';
import { dateText, money, modes, stateNames } from '../admin/billingFormat';
import type { Mode, Order, Plan } from '../admin/types';
import Icon from '../components/MaterialIcon';
import '../admin/commerce.css';

type Offer = Omit<Plan, 'listed' | 'routes'>;
type Catalog = {
  mode: Mode;
  current: { name: string; id: string; until?: string; tokens?: number; token_cap?: number };
  orders: Order[];
  plans: Offer[];
};

export default function Billing({ email }: { email: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [catalog, set] = useState<Catalog>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const [chosen, pick] = useState<Offer>();
  const [open, show] = useState(() => new URLSearchParams(location.search).get('billing') === '1');
  const [done, notify] = useState('');
  async function load(offer?: Offer) {
    if (busy) return;
    wait(true);
    fail('');
    notify('');
    try {
      const next = await request<Catalog>(
        'billing',
        offer
          ? {
              email,
              action: 'buy',
              mode: catalog?.mode,
              plan: offer.id,
              amount: offer.amount,
              name: offer.name,
              days: offer.days,
            }
          : undefined,
      );
      set(next);
      pick(undefined);
      if (offer)
        notify(
          next.mode === 'demo'
            ? 'Đã tạo đơn thử. Chờ Admin duyệt rồi nhấn Làm mới.'
            : 'Đơn đã tạo. Mở liên kết payOS để quét mã QR.',
        );
      await updateManagedStatus().catch(() => {});
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (!open) return;
    const el = dialog.current!;
    el.showModal();
    void load();
    return () => el.close();
    // The catalog is reloaded on opening, not while a member is reviewing a quote.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <>
      <button className="secondary ws-open" onClick={() => show(true)}>
        Gói dịch vụ
      </button>
      {open &&
        createPortal(
          <dialog
            className="ws-shop"
            ref={dialog}
            aria-labelledby="ws-title"
            onCancel={(e) => {
              e.preventDefault();
              show(false);
              pick(undefined);
            }}
          >
            <div className="ws-shop-head">
              <div>
                <small>WORKOUTSMART AI</small>
                <h2 id="ws-title">Gói dịch vụ</h2>
              </div>
              <button onClick={() => void load()} disabled={busy}>
                Làm mới
              </button>
              <button
                aria-label="Đóng gói dịch vụ"
                onClick={() => {
                  show(false);
                  pick(undefined);
                }}
              >
                <Icon name="close" />
              </button>
            </div>
            <section aria-live="polite">
              {error && <p role="alert">{error}</p>}
              {busy && <p>Đang xử lý…</p>}
              {done && <p>{done}</p>}
            </section>
            {catalog && (
              <>
                <p>
                  Bạn đang dùng <strong>{catalog.current.name}</strong>
                  {catalog.current.until ? ' đến ' + dateText(catalog.current.until) : ''}.
                </p>
                {catalog.current.token_cap != null && (
                  <p>
                    Token tháng này · {(catalog.current.tokens ?? 0).toLocaleString('vi-VN')} /{' '}
                    {catalog.current.token_cap.toLocaleString('vi-VN')}
                  </p>
                )}
                {catalog.mode !== 'live' && (
                  <p className="ws-banner">
                    {catalog.mode === 'off'
                      ? 'Hiện chưa nhận thanh toán.'
                      : 'Chế độ thử nghiệm · Không chuyển tiền. Quản trị viên duyệt đơn thử.'}
                  </p>
                )}
                {chosen ? (
                  <article className="ws-confirm">
                    <h3>Xác nhận {chosen.name}</h3>
                    <p>
                      {money(chosen.amount)} · {chosen.days} ngày · Không tự động gia hạn
                    </p>
                    <button onClick={() => pick(undefined)} disabled={busy}>
                      Quay lại
                    </button>
                    <button className="accent" onClick={() => void load(chosen)} disabled={busy}>
                      {catalog.mode === 'demo' ? 'Tạo đơn thử' : 'Tạo đơn payOS'}
                    </button>
                  </article>
                ) : (
                  <>
                    {catalog.orders
                      .filter((o) => o.state === 'pending' || o.state === 'creating')
                      .map((o) => (
                        <article className="ws-confirm" key={o.code}>
                          <strong>
                            {o.label} · {money(o.amount)} · #{o.code}
                          </strong>
                          <p>
                            {o.mode === 'demo' ? 'Chờ Admin duyệt' : 'Chờ thanh toán'} · Hết hạn{' '}
                            {dateText(o.deadline)}
                          </p>
                          {o.checkout && (
                            <a href={o.checkout} rel="noreferrer" className="accent">
                              Mở mã QR payOS
                            </a>
                          )}
                        </article>
                      ))}
                    <div className="ws-grid">
                      {catalog.plans.map((p, i) => {
                        const current = p.id === catalog.current.id;
                        const can = catalog.current.id === 'free' || current;
                        return (
                          <article key={p.id} data-tone={i % 4} className="ws-tier">
                            <h3>{p.name}</h3>
                            <div className="ws-price">
                              {money(p.amount)}{' '}
                              <small>{p.amount ? '/ ' + p.days + ' ngày' : 'Không thời hạn'}</small>
                            </div>
                            <dl>
                              <dt>AI mỗi ngày</dt>
                              <dd>{p.daily} lượt</dd>
                              <dt>Mỗi tháng</dt>
                              <dd>{p.monthly ?? 'Không giới hạn'}</dd>
                              {p.rpm != null && (
                                <>
                                  <dt>Lượt / phút</dt>
                                  <dd>{p.rpm}</dd>
                                </>
                              )}
                              {p.token_cap != null && (
                                <>
                                  <dt>Token / tháng</dt>
                                  <dd>{p.token_cap.toLocaleString('vi-VN')}</dd>
                                </>
                              )}
                              <dt>Token đầu ra</dt>
                              <dd>{p.output_tokens}</dd>
                              <dt>Tra cứu tài liệu</dt>
                              <dd>{p.rag ? 'Có' : 'Tắt'}</dd>
                            </dl>
                            {p.amount === 0 ? (
                              <small>{current ? 'Gói hiện tại' : 'Gói mặc định khi hết hạn'}</small>
                            ) : (
                              <button
                                className="accent"
                                disabled={
                                  !can ||
                                  busy ||
                                  catalog.mode === 'off' ||
                                  catalog.orders.some(
                                    (o) => o.state === 'pending' || o.state === 'creating',
                                  )
                                }
                                onClick={() => {
                                  pick(p);
                                  dialog.current?.scrollTo?.(0, 0);
                                }}
                              >
                                {can
                                  ? (current ? 'Gia hạn ' : 'Chọn ') + p.name
                                  : 'Đổi sau khi hết hạn'}
                              </button>
                            )}
                          </article>
                        );
                      })}
                    </div>
                    <details>
                      <summary>Thời hạn và lượt AI được tính thế nào?</summary>
                      <p>
                        Gia hạn cùng gói sẽ cộng thêm ngày. Hết hạn sẽ về gói miễn phí. Lượt tính
                        theo ngày và tháng UTC, bao gồm yêu cầu đã gửi kể cả khi model báo lỗi. Hạn
                        mức riêng và tổng dịch vụ vẫn áp dụng.
                      </p>
                    </details>
                    {catalog.orders.length > 0 && (
                      <details>
                        <summary>Lịch sử đơn hàng</summary>
                        {catalog.orders.map((o) => (
                          <div className="ws-item" key={o.code}>
                            <strong>
                              #{o.code} · {o.label}
                            </strong>
                            <span>
                              {money(o.amount)} · {modes[o.mode]} · {stateNames[o.state]}
                            </span>
                          </div>
                        ))}
                      </details>
                    )}
                  </>
                )}
              </>
            )}
          </dialog>,
          document.body,
        )}
    </>
  );
}
