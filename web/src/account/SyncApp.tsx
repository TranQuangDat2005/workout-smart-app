import SyncIdentity from './SyncIdentity';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import App from '../App';
import { attachAccount, request, type AccountState } from './storage';
import {
  bridge,
  diff,
  persist,
  restore,
  selectOrigin,
  synchronize,
  type Choice,
  type Replica,
} from './replica';
import './account.css';
import './sync.css';

const flag = 'workoutsmart.trusted-device';
export function replicaEnabled() {
  if (bridge) return true;
  try {
    return localStorage.getItem(flag) === 'yes';
  } catch {
    return false;
  }
}
export async function enableOffline() {
  if (
    !confirm(
      'Chỉ bật trên thiết bị riêng. Người mở trình duyệt này có thể xem hồ sơ và lịch tập đã lưu khi không có mạng.',
    )
  )
    return;
  if (!('serviceWorker' in navigator))
    throw Error('Chế độ offline cần HTTPS và trình duyệt hỗ trợ Service Worker.');
  await navigator.serviceWorker.register('/offline.js');
  await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) =>
      setTimeout(() => reject(Error('Chưa tải xong bản offline. Hãy thử lại.')), 20000),
    ),
  ]);
  localStorage.setItem(flag, 'yes');
  location.reload();
}
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const statusOf = (error: unknown) => (error as { status?: number })?.status;
function pending(value: Replica) {
  return Object.keys(diff(value.base, value.account.documents)).length > 0;
}

export default function SyncApp() {
  const local = useRef<Replica | null>(null);
  const busy = useRef(false);
  const saving = useRef(false);
  const stale = useRef(false);
  const [ready, setReady] = useState(false);
  const [fatal, setFatal] = useState('');
  const [status, setStatus] = useState('Đang mở dữ liệu…');
  const [auth, setAuth] = useState(false);
  const [register, setRegister] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [conflict, setConflict] = useState<{ version: number; conflicts: string[] }>();
  const [reload, setReload] = useState(false);

  function bind(value: Replica) {
    local.current = value;
    attachAccount(value.account, async (changes) => {
      if (stale.current) throw Error('Có dữ liệu mới. Hãy tải lại trước khi lưu.');
      if (saving.current) throw Error('Đang lưu. Hãy thử lại.');
      saving.current = true;
      try {
        const old = local.current!;
        const next = {
          ...old,
          account: { ...old.account, documents: { ...old.account.documents, ...changes } },
        };
        await persist(next);
        bind(next);
        setStatus(old.account.email ? 'Đã lưu trên máy · chờ đồng bộ' : 'Chỉ trên thiết bị');
        if (old.account.email) window.setTimeout(() => void sync(), 300);
      } finally {
        saving.current = false;
      }
    });
  }
  async function sync(decision?: { version: number; choice: Choice }) {
    const before = local.current;
    if (!before?.account.email || busy.current || saving.current || stale.current) return;
    busy.current = true;
    try {
      const result = await synchronize(
        before,
        {
          get: () => request<AccountState>('state'),
          put: async (email, version, changes) =>
            (await request<{ version: number }>('state', { email, version, changes })).version,
        },
        decision,
      );
      if (before !== local.current || saving.current) return;
      if (result.kind === 'conflict') {
        setConflict(result);
        setStatus('Hai thiết bị đã sửa cùng dữ liệu');
        return;
      }
      setConflict(undefined);
      if (JSON.stringify(before) !== JSON.stringify(result.value)) {
        saving.current = true;
        try {
          await persist(result.value);
          bind(result.value);
        } finally {
          saving.current = false;
        }
      }
      if (result.refresh) {
        stale.current = true;
        setReload(true);
        setStatus('Đã nhận dữ liệu mới · tải lại để áp dụng');
      } else setStatus('Đã đồng bộ');
    } catch (error) {
      const code = statusOf(error);
      if (code === 401) {
        setStatus('Phiên đã hết hạn · đăng nhập lại để đồng bộ');
      } else if (code === 409) setStatus('Máy chủ vừa thay đổi · sẽ thử lại');
      else
        setStatus(
          (pending(local.current!) ? 'Đã lưu trên máy. ' : '') +
            (error instanceof TypeError ? 'Đang offline' : message(error)),
        );
    } finally {
      busy.current = false;
    }
  }
  useEffect(() => {
    let stopped = false;
    async function start() {
      let saved = await restore();
      if (stopped) return;
      if (!saved && !bridge) {
        try {
          const account = await request<AccountState>('state');
          if (stopped) return;
          saved = { origin: location.origin, account, base: { ...account.documents } };
          await persist(saved);
        } catch (e) {
          if (statusOf(e) !== 401) throw e;
        }
      }
      if (stopped) return;
      if (saved) {
        bind(saved);
        setStatus(saved.account.email ? 'Đã mở bản trên máy' : 'Chỉ trên thiết bị');
        void sync();
      } else {
        setAuth(true);
        setStatus('');
      }
      setReady(true);
    }
    void start().catch((e) => {
      if (!stopped) setFatal(message(e));
    });
    const resume = () => {
      if (!document.hidden) void sync();
    };
    const timer = window.setInterval(resume, 30000);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, []);

  async function change(action: () => Promise<void>) {
    if (busy.current || saving.current) {
      setStatus('Đang đồng bộ, vui lòng thử lại.');
      return;
    }
    busy.current = true;
    setWaiting(true);
    try {
      await action();
      location.reload();
    } catch (error) {
      setStatus(message(error));
      busy.current = false;
      setWaiting(false);
    }
  }
  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const old = local.current;
    void change(async () => {
      const origin = selectOrigin(old?.origin || String(form.get('origin')));
      const email = old?.account.email || String(form.get('email')).trim().toLowerCase();
      if (
        old &&
        !old.account.email &&
        pending(old) &&
        !confirm(
          'Đồng bộ dữ liệu trên máy với ' +
            email +
            ' tại ' +
            origin +
            '? Các mục trùng sẽ cần bạn chọn.',
        )
      )
        throw Error('Đã hủy.');
      await request(register ? 'register' : 'login', { email, password: form.get('password') });
      const account = await request<AccountState>('state');
      if (account.email !== email) throw Error('Phiên không khớp tài khoản.');
      if (!old) await persist({ origin, account, base: { ...account.documents } });
      else if (!old.account.email)
        await persist({ ...old, origin, account: { ...old.account, email } });
    });
  }
  function clear() {
    const old = local.current;
    if (
      old &&
      pending(old) &&
      !confirm('Còn thay đổi chưa đồng bộ. Xóa vĩnh viễn các thay đổi này trên máy?')
    )
      return;
    if (!confirm('Xóa bản ngoại tuyến và đăng xuất trên thiết bị này?')) return;
    void change(async () => {
      if (old?.account.email) {
        try {
          await request('logout', { email: old.account.email });
        } catch (error) {
          if (
            statusOf(error) !== 401 &&
            (!bridge || !confirm('Không kết nối được. Chỉ xóa phiên trên máy này?'))
          )
            throw error;
        }
      }
      if (old?.account.email) {
        const prefix =
          (bridge ? old.origin + '/' : '') +
          'workoutsmart.web.ai-key.v1:' +
          old.account.email +
          ':';
        for (const name of Object.keys(localStorage))
          if (name.startsWith(prefix)) localStorage.removeItem(name);
      }
      await persist(null);
      localStorage.removeItem(flag);
    });
  }

  if (!ready)
    return (
      <main className="local-page">
        <section className="local-card">
          <p>{fatal || status}</p>
          {fatal && <button onClick={() => location.reload()}>Thử lại</button>}
        </section>
      </main>
    );
  const saved = local.current;
  if (auth || !saved)
    return (
      <main className="sync-entry">
        <div className="sync-shell">
          <SyncIdentity />
          <section className="local-card sync-login">
            <p className="eyebrow">ĐỒNG BỘ THIẾT BỊ</p>
            <h1>{register ? 'Tạo tài khoản' : 'Kết nối với web'}</h1>
            <p>Dùng tài khoản web hoặc bắt đầu ngay trên thiết bị này.</p>
            <form onSubmit={signIn}>
              {bridge && (
                <label>
                  Máy chủ HTTPS
                  <input
                    name="origin"
                    type="url"
                    required
                    placeholder="https://fit.example.com"
                    defaultValue={saved?.origin}
                    readOnly={!!saved?.origin}
                  />
                </label>
              )}
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  required
                  defaultValue={saved?.account.email}
                  readOnly={!!saved?.account.email}
                />
              </label>
              <label>
                Mật khẩu
                <input
                  name="password"
                  type="password"
                  autoComplete={register ? 'new-password' : 'current-password'}
                  required
                  minLength={register ? 12 : 1}
                />
              </label>
              <button className="primary" disabled={waiting}>
                {register ? 'Đăng ký' : 'Đăng nhập'}
              </button>
            </form>
            {!saved?.account.email && (
              <button className="sync-link" onClick={() => setRegister(!register)}>
                {register ? 'Đã có tài khoản' : 'Tạo tài khoản'}
              </button>
            )}
            {saved ? (
              <button className="secondary" onClick={() => setAuth(false)}>
                Tiếp tục ngoại tuyến
              </button>
            ) : (
              bridge && (
                <button
                  className="secondary"
                  disabled={waiting}
                  onClick={() =>
                    void change(() =>
                      persist({
                        origin: '',
                        account: { email: '', version: 0, documents: {} },
                        base: {},
                      }),
                    )
                  }
                >
                  Dùng offline trước
                </button>
              )
            )}
            {(saved || !bridge) && (
              <button className="sync-link remove-copy" onClick={clear}>
                {bridge ? 'Xóa bản trên máy' : 'Thoát chế độ offline'}
              </button>
            )}
            <p role="status">{status}</p>
          </section>
        </div>
      </main>
    );
  return (
    <>
      <header className="web-account sync-bar">
        <span role="status">{status}</span>
        {reload ? (
          <button className="primary" onClick={() => location.reload()}>
            Tải lại
          </button>
        ) : saved.account.email ? (
          <button className="secondary" onClick={() => void sync()}>
            Đồng bộ
          </button>
        ) : null}
        {!saved.account.email && (
          <button className="secondary" onClick={() => setAuth(true)}>
            Kết nối web
          </button>
        )}
        <details className="sync-more">
          <summary aria-label="Quản lý thiết bị">•••</summary>
          <div>
            <span>{saved.account.email || 'Hồ sơ trên máy'}</span>
            {saved.account.email && (
              <button className="secondary" onClick={() => setAuth(true)}>
                Đăng nhập lại
              </button>
            )}
            <button className="secondary" onClick={clear}>
              Xóa bản trên máy
            </button>
          </div>
        </details>
        {conflict && (
          <section role="alert">
            <p>Chọn bản giữ lại cho các mục sau. Bản còn lại của các mục này sẽ bị thay thế.</p>
            <p>{conflict.conflicts.map((k) => k.replace('workoutsmart.web.', '')).join(', ')}</p>
            {(['device', 'server'] as const).map((choice) => (
              <button
                key={choice}
                className="secondary"
                onClick={() => {
                  if (confirm('Xác nhận thay thế bản còn lại?'))
                    void sync({ version: conflict.version, choice });
                }}
              >
                Giữ bản {choice === 'device' ? 'trên máy' : 'trên web'}
              </button>
            ))}
          </section>
        )}
      </header>
      <App />
    </>
  );
}
