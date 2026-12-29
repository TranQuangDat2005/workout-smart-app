import { useState } from 'react';
import type { Plan, Report, Save, Member } from './types';
import Icon from '../components/MaterialIcon';
import ValidatedForm from '../components/ValidatedForm';
import { money, dateText } from './billingFormat';

const blank: Plan = {
  id: '',
  name: '',
  amount: 49000,
  days: 30,
  daily: 30,
  monthly: null,
  rpm: null,
  token_cap: null,
  output_tokens: 4096,
  listed: false,
  rag: true,
  routes: [],
};
export default function Plans({ data, save, busy }: { data: Report; save: Save; busy: boolean }) {
  const [draft, set] = useState<Plan>();
  const free = draft?.id === 'free';
  if (!draft)
    return (
      <>
        <div className="saas-heading ws-tools">
          <p>
            {data.plans.filter((p) => p.listed).length} gói hiển thị · Chính sách mới áp dụng cả cho
            thành viên hiện tại.
          </p>
          <button className="accent" onClick={() => set(blank)}>
            <Icon name="add" />
            Tạo gói
          </button>
        </div>
        <div className="ws-grid">
          {data.plans.map((p, i) => (
            <article key={p.id} className="ws-tier" data-tone={i % 4}>
              <div className="saas-heading">
                <h2>{p.name}</h2>
                <small className="ws-badge" data-on={p.listed}>
                  {p.listed ? 'Đang hiển thị' : 'Đang ẩn'}
                </small>
              </div>
              <div className="ws-price">
                {money(p.amount)} <small>{p.amount ? '/ ' + p.days + ' ngày' : 'Mặc định'}</small>
              </div>
              <dl>
                <dt>Lượt mỗi ngày</dt>
                <dd>{p.daily ?? data.policy.per_member}</dd>
                <dt>Lượt mỗi tháng</dt>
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
                <dt>Model</dt>
                <dd>{p.routes.length || 'Mặc định'}</dd>
                <dt>Kho kiến thức</dt>
                <dd>{p.rag ? 'Có' : 'Tắt'}</dd>
              </dl>
              <button onClick={() => set(p)}>
                <Icon name="edit" />
                Chỉnh sửa {p.name}
              </button>
            </article>
          ))}
        </div>
      </>
    );
  function patch(fields: Partial<Plan>) {
    set((prev) => prev && { ...prev, ...fields });
  }
  return (
    <article className="ws-panel">
      <div className="saas-heading">
        <h2>{draft.id ? 'Chỉnh sửa ' + draft.name : 'Tạo gói dịch vụ'}</h2>
        <button disabled={busy} onClick={() => set(undefined)}>
          Quay lại
        </button>
      </div>
      <ValidatedForm
        onSubmit={async (e) => {
          const form = new FormData(e.currentTarget);
          const n = (k: string) => Number(form.get(k));
          if (
            await save({
              ...draft,
              action: 'plan',
              name: form.get('name'),
              amount: free ? 0 : n('amount'),
              days: free ? 30 : n('days'),
              daily: form.get('daily') === '' ? null : n('daily'),
              monthly: form.get('monthly') === '' ? null : n('monthly'),
              rpm: form.get('rpm') === '' ? null : n('rpm'),
              token_cap: form.get('cap') === '' ? null : n('cap'),
              output_tokens: n('tokens'),
            })
          )
            set(undefined);
        }}
      >
        <label>
          Tên gói
          <input name="name" required maxLength={50} defaultValue={draft.name} autoFocus />
        </label>
        {!free && (
          <div className="ws-pair">
            <label>
              Giá (VND)
              <input
                name="amount"
                required
                inputMode="numeric"
                data-decimals="0"
                min={2000}
                max={100000000}
                defaultValue={draft.amount}
              />
            </label>
            <label>
              Thời hạn (ngày)
              <input
                name="days"
                required
                type="number"
                min={1}
                max={3660}
                defaultValue={draft.days}
              />
            </label>
          </div>
        )}
        <div className="ws-pair">
          <label>
            Lượt AI mỗi ngày
            <input
              name="daily"
              inputMode="numeric"
              data-decimals="0"
              min={0}
              max={1000000}
              defaultValue={draft.daily ?? ''}
              placeholder={'Mặc định · ' + data.policy.per_member}
            />
          </label>
          <label>
            Lượt AI mỗi tháng
            <input
              name="monthly"
              inputMode="numeric"
              data-decimals="0"
              min={0}
              max={10000000}
              defaultValue={draft.monthly ?? ''}
              placeholder="Không giới hạn"
            />
          </label>
        </div>
        <small>
          Để trống ngày để dùng mặc định, trống tháng để bỏ giới hạn tháng. Nhập 0 để tắt. Đặt lại
          theo lịch UTC.
        </small>
        <details>
          <summary>Giới hạn nâng cao · Phút và token</summary>
          <label>
            Lượt mỗi phút
            <input
              name="rpm"
              inputMode="numeric"
              data-decimals="0"
              min={0}
              max={10000}
              defaultValue={draft.rpm ?? ''}
              placeholder="Không giới hạn"
            />
          </label>
          <label>
            Token mỗi tháng
            <input
              name="cap"
              inputMode="numeric"
              data-decimals="0"
              min={0}
              max={1000000000}
              defaultValue={draft.token_cap ?? ''}
              placeholder="Không giới hạn"
            />
          </label>
          <small>
            Tạm giữ theo kích thước câu hỏi, ngữ cảnh và trần trả lời. Khi model trả số token thực
            tế, hệ thống điều chỉnh lại. Nếu thiếu thống kê hoặc yêu cầu lỗi, giữ mức ước tính.
          </small>
        </details>
        <label>
          Token đầu ra tối đa mỗi lần
          <input
            name="tokens"
            type="number"
            min={64}
            max={8192}
            required
            defaultValue={draft.output_tokens}
          />
        </label>
        <fieldset>
          <legend>Model được phép dùng</legend>
          <p>
            Không chọn để dùng model mặc định. Model được chọn đầu tiên sẽ mở trước. Chỉ model đã
            bật và có khóa mới dùng được.
          </p>
          {data.services.map((s) => (
            <div key={s.id} className="ws-options">
              <strong>
                {s.name} {(!s.enabled || !s.configured) && <small> · Chưa sẵn sàng</small>}
              </strong>
              {s.models.map((model) => {
                const has = (v: Plan['routes'][number]) => v.service === s.id && v.model === model;
                return (
                  <label className="saas-check" key={model}>
                    <input
                      type="checkbox"
                      checked={draft.routes.some(has)}
                      onChange={(e) =>
                        patch({
                          routes: e.target.checked
                            ? [...draft.routes, { service: s.id, model }]
                            : draft.routes.filter((v) => !has(v)),
                        })
                      }
                    />
                    {model}
                  </label>
                );
              })}
            </div>
          ))}
        </fieldset>
        <label className="saas-check">
          <input
            type="checkbox"
            checked={draft.rag}
            onChange={(e) => patch({ rag: e.target.checked })}
          />
          Dùng kho kiến thức khi trả lời
        </label>
        {!free && (
          <label className="saas-check">
            <input
              type="checkbox"
              checked={draft.listed}
              onChange={(e) => patch({ listed: e.target.checked })}
            />
            Hiển thị cho thành viên
          </label>
        )}
        <button className="accent" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu gói'}
        </button>
      </ValidatedForm>
    </article>
  );
}

export function Grant({
  m,
  plans,
  busy,
  save,
}: {
  m: Member;
  plans: Plan[];
  busy: boolean;
  save: Save;
}) {
  const [id, choose] = useState(m.plan_id ?? 'free');
  const p = plans.find((v) => v.id === id);
  if (!p || m.locked) return null;
  return (
    <ValidatedForm
      className="saas-inline ws-grant"
      onSubmit={async (e) => {
        const days = Number(new FormData(e.currentTarget).get('days') ?? 1);
        if (
          confirm(
            (id === 'free'
              ? 'Chuyển về Free'
              : (m.plan_id === id ? 'Gia hạn ' : 'Đổi sang ') +
                p.name +
                ' trong ' +
                days +
                ' ngày') +
              ' cho ' +
              m.email +
              '? Đổi gói thay thế thời hạn cũ. Không thu tiền.',
          )
        )
          await save({ action: 'grant', id: m.id, plan: id, days });
      }}
    >
      <label>
        Gói của thành viên
        <select value={id} onChange={(e) => choose(e.target.value)}>
          {plans.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </label>
      {id !== 'free' && (
        <label>
          Số ngày
          <input
            key={id}
            name="days"
            required
            type="number"
            min={1}
            max={3660}
            defaultValue={p.days}
          />
        </label>
      )}
      <button disabled={busy || (id === 'free' && m.plan_id === 'free')}>
        {id !== 'free' && id === m.plan_id ? 'Gia hạn' : 'Đổi gói'}
      </button>
      <small>
        Cấp thủ công, không ghi nhận doanh thu.{' '}
        {m.plan_id !== 'free' && m.plan_until ? 'Hết hạn ' + dateText(m.plan_until) : ''}
      </small>
    </ValidatedForm>
  );
}
