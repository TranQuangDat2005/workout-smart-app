import ValidatedForm from '../components/ValidatedForm';
import { useState } from 'react';
import Icon from '../components/MaterialIcon';
import { completionUrl, importOpenApi } from '../account/customAI';
import type { Report, Service, Save } from './types';

type Props = { report: Report; save: Save; busy: boolean };
export default function Providers(props: Props) {
  const { report, busy, save } = props;
  const [edit, choose] = useState<Service | 'new'>();
  const selected = report.services.find((s) => s.id === report.policy.service);
  if (edit)
    return (
      <Editor
        {...props}
        existing={edit === 'new' ? undefined : edit}
        close={() => choose(undefined)}
      />
    );
  return (
    <>
      <div className="saas-heading">
        <p>
          {selected
            ? 'Mặc định · ' + selected.name + ' / ' + report.policy.model
            : 'Chưa chọn model mặc định cho thành viên.'}
        </p>
        {selected?.configured && (
          <button disabled={busy} onClick={() => void save({ action: 'test' })}>
            <Icon name="auto_awesome" />
            Thử AI · 1 lượt
          </button>
        )}
        <button className="accent" onClick={() => choose('new')}>
          <Icon name="add" />
          Thêm dịch vụ
        </button>
      </div>
      {!report.canStoreKey && (
        <p role="alert">Để nhập khóa tại đây, đặt WORKOUTSMART_AI_MASTER_KEY trên máy chủ.</p>
      )}
      <div className="saas-grid">
        {report.services.map((s) => (
          <article key={s.id} className={s === selected ? 'chosen' : ''}>
            <div className="saas-heading">
              <h2>{s.name}</h2>
              <small>
                {s === selected && s.configured
                  ? 'Mặc định'
                  : !s.enabled
                    ? 'Đang tắt'
                    : s.configured
                      ? 'Đã có khóa'
                      : 'Chưa có khóa'}
              </small>
            </div>
            <p>
              {s.endpoint ? new URL(s.endpoint).hostname : 'Tích hợp sẵn'} · {s.models.length} model
            </p>
            {s.models.map((model) => (
              <div className="saas-model" key={model}>
                <strong>{model}</strong>
                {s === selected && s.configured && model === report.policy.model ? (
                  <Icon name="check" />
                ) : s.enabled && s.configured ? (
                  <button
                    disabled={busy}
                    onClick={() => void save({ action: 'default', id: s.id, model })}
                  >
                    Đặt mặc định
                  </button>
                ) : null}
              </div>
            ))}
            <div className="saas-heading">
              <button aria-label={'Cấu hình ' + s.name} onClick={() => choose(s)}>
                <Icon name="edit" />
                Cấu hình
              </button>
              {s.endpoint && s !== selected && (
                <button
                  className="warn"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('Gỡ ' + s.name + ' cùng khóa và danh sách model?'))
                      void save({ action: 'delete', id: s.id });
                  }}
                >
                  Gỡ
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function Editor({
  existing: s,
  close,
  report,
  save,
  busy,
}: Props & { existing?: Service; close: () => void }) {
  const custom = !s || !!s.endpoint;
  const active = report.policy.service === s?.id;
  const [exact, setExact] = useState(!!s?.endpoint && !s.endpoint.endsWith('/chat/completions'));
  const [name, setName] = useState(s?.name ?? '');
  const [endpoint, url] = useState(s?.endpoint ?? '');
  const [models, list] = useState(s?.models.join('\n') ?? '');
  const [pick, setPick] = useState(active ? (report.policy.model ?? '') : '');
  const [enabled, toggle] = useState(s?.enabled ?? true);
  const [error, fail] = useState('');
  const [clearKey, setClearKey] = useState(false);
  const [revision] = useState(report.policy.revision);
  const stale = revision !== report.policy.revision;
  const names = Array.from(
    new Set(
      models
        .split(/[\n,]/)
        .map((m) => m.trim())
        .filter(Boolean),
    ),
  );
  const selected = names.includes(pick) ? pick : (names[0] ?? '');
  const [makeDefault, setDefault] = useState(active || !report.policy.service);
  return (
    <article className="saas-limits">
      <div className="saas-heading">
        <h2>{s?.name ?? 'Dịch vụ tương thích OpenAI'}</h2>
        <button disabled={busy} onClick={close}>
          Quay lại
        </button>
      </div>
      {stale && (
        <p role="alert">Cấu hình đã thay đổi. Hãy quay lại và mở lại dịch vụ trước khi sửa.</p>
      )}
      <ValidatedForm
        autoComplete="off"
        onInput={() => fail('')}
        check={() => {
          const entries = models
            .split(/[\n,]/)
            .map((v) => v.trim())
            .filter(Boolean);
          if (entries.length !== names.length)
            return { name: 'models', message: 'Có mã model bị lặp. Mỗi mã chỉ nhập một lần.' };
          if (names.length > 50)
            return { name: 'models', message: 'Mỗi dịch vụ hỗ trợ tối đa 50 model.' };
          const invalid = names.findIndex(
            (m) =>
              !/^[A-Za-z0-9][A-Za-z0-9_.:/@+-]{0,149}$/.test(m) ||
              (s?.id === 'gemini' && !/^[A-Za-z0-9_.-]+$/.test(m)),
          );
          if (invalid !== -1)
            return {
              name: 'models',
              message:
                'Mã thứ ' +
                (invalid + 1) +
                ' không hợp lệ. Kiểm tra ký tự, khoảng trắng và giới hạn 150 ký tự.',
            };
          if (custom)
            try {
              completionUrl(endpoint, exact);
            } catch (e) {
              return { name: 'endpoint', message: (e as Error).message };
            }
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          fail('');
          const form = e.currentTarget;
          const f = new FormData(form);
          try {
            if (!names.length) throw Error('Cần ít nhất một model.');
            const target = custom ? completionUrl(endpoint, exact) : null;
            const key = String(f.get('key') ?? '').trim();
            if (s?.endpoint && target !== s.endpoint && !key)
              throw Error('Cần nhập khóa mới khi thay địa chỉ dịch vụ.');
            if (stale || busy) return;
            if (enabled && makeDefault && !key && !s?.configured && !clearKey)
              throw Error('Nhập khóa API trước khi đặt model mặc định.');
            if (
              active &&
              (!enabled || clearKey) &&
              !confirm('Thay đổi này có thể ngừng AI trực tuyến cho mọi người. Tiếp tục?')
            )
              return;
            if (
              await save({
                action: 'service',
                id: s?.id,
                name: f.get('name'),
                endpoint: target,
                models: names,
                enabled,
                key,
                clearKey,
                useDefault: enabled && makeDefault && !clearKey ? selected : null,
              })
            )
              close();
          } catch (err) {
            fail((err as Error).message);
          } finally {
            const input = form.elements.namedItem('key') as HTMLInputElement | null;
            if (input) input.value = '';
          }
        }}
      >
        {custom && (
          <>
            {!s && (
              <div className="ws-presets">
                <button
                  type="button"
                  onClick={() => {
                    setName('VILAO');
                    url('https://api.vilao.ai/v1');
                    setExact(false);
                    list('');
                    fail('');
                  }}
                >
                  Dùng mẫu VILAO
                </button>
                <small>Hoặc nhập dịch vụ tương thích OpenAI của bạn.</small>
              </div>
            )}
            <label>
              Tên hiển thị
              <input
                required
                maxLength={64}
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="AI của phòng tập"
              />
            </label>
            <label>
              URL gốc hoặc Chat Completions
              <input
                required
                type="url"
                name="endpoint"
                maxLength={500}
                value={endpoint}
                onChange={(e) => url(e.target.value)}
                placeholder="https://api.example.com/v1"
              />
            </label>
            <label className="saas-check">
              <input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)} />
              Gửi tới đúng URL trên, không thêm đường dẫn
            </label>
            <small>
              Đích gửi Chat Completions
              <code>
                {(() => {
                  try {
                    return completionUrl(endpoint, exact);
                  } catch {
                    return 'Nhập URL HTTPS hợp lệ';
                  }
                })()}
              </code>
            </small>
            <label>
              Hoặc nhập OpenAPI 3 (.json)
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  e.target.value = '';
                  try {
                    if (file.size > 2000000) throw Error('Tối đa 2 MB');
                    const next = importOpenApi(await file.text());
                    url(next.url);
                    setExact(false);
                    if (next.model) list(next.model);
                    fail('');
                  } catch (err) {
                    fail((err as Error).message);
                  }
                }}
              />
            </label>
            <small>
              Chỉ dùng HTTPS công khai hỗ trợ Bearer. Xác minh tên miền trước khi dán khóa.
            </small>
          </>
        )}
        <label>
          Model, mỗi dòng một mã
          <textarea
            rows={3}
            name="models"
            spellCheck={false}
            required
            value={models}
            onChange={(e) => list(e.target.value)}
            placeholder="vendor/model"
          />
        </label>
        <label>
          Khóa API
          <input
            key={endpoint + String(clearKey) + String(exact)}
            name="key"
            data-api-key=""
            disabled={!report.canStoreKey || clearKey}
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={512}
            placeholder={s?.configured ? 'Để trống để giữ khóa hiện có' : 'Dán khóa của dịch vụ'}
          />
        </label>
        {s?.configured && !clearKey && (
          <small>
            Để trống để giữ khóa hiện có. Khi thay địa chỉ, hãy nhập khóa của dịch vụ mới.
          </small>
        )}
        {s?.keySource === 'stored' && (
          <label className="saas-check">
            <input
              type="checkbox"
              name="clear"
              checked={clearKey}
              onChange={(e) => setClearKey(e.currentTarget.checked)}
            />
            Xóa khóa đã lưu, dùng khóa môi trường nếu có
          </label>
        )}
        {s?.keySource === 'env' && <small>Đang dùng khóa từ môi trường máy chủ.</small>}
        <label className="saas-check">
          <input type="checkbox" checked={enabled} onChange={(e) => toggle(e.target.checked)} />
          Bật dịch vụ
        </label>
        {enabled && (
          <>
            <label className="saas-check">
              <input
                disabled={active}
                type="checkbox"
                checked={makeDefault}
                onChange={(e) => setDefault(e.target.checked)}
              />
              Dùng làm mặc định cho thành viên
            </label>
            {makeDefault && (
              <label>
                Model mặc định
                <select value={selected} onChange={(e) => setPick(e.target.value)}>
                  {names.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="accent" disabled={busy || stale}>
          {busy ? 'Đang lưu…' : 'Lưu dịch vụ'}
        </button>
      </ValidatedForm>
    </article>
  );
}
