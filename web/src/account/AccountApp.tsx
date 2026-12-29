import AccountBar from './AccountBar';
import SyncIdentity from './SyncIdentity';
import Billing from './Billing';
import PasswordField from './PasswordField';
import ValidatedForm from '../components/ValidatedForm';
import './sync.css';
import { lazy, Suspense, FormEvent, useEffect, useState } from 'react';
import Icon from '../components/MaterialIcon';
import App from '../App';
import './account.css';
import { AccountState, attachAccount, request } from './storage';

const Admin = lazy(() => import('../admin/Admin'));
const sessionSignal = 'workoutsmart.account.changed';
export default function AccountApp() {
  const adminPage = location.hash === '#admin';
  const [email, setEmail] = useState<string | null>();
  const [hosted, setHosted] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    request<AccountState>('state')
      .then((state) => {
        if (active) {
          attachAccount(state);
          setAdmin(!!state.admin);
          setHosted(!!state.assistant?.managed);
          setEmail(state.email);
        }
      })
      .catch((e) => {
        if (active) {
          if (e.status === 401) setEmail(null);
          else setError('Không thể kết nối máy chủ.');
        }
      });
    const changed = (event: StorageEvent) => {
      if (event.key === sessionSignal) location.reload();
    };
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener('storage', changed);
    window.addEventListener('pageshow', restored);
    return () => {
      active = false;
      window.removeEventListener('storage', changed);
      window.removeEventListener('pageshow', restored);
    };
  }, []);
  async function changeSession(route: string, data: unknown) {
    setBusy(true);
    setError('');
    try {
      await request(route, data);
      try {
        localStorage.setItem(sessionSignal, crypto.randomUUID());
      } finally {
        location.reload();
      }
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void changeSession(register ? 'register' : 'login', {
      email: values.get('email'),
      password: values.get('password'),
    });
  }
  if (email && admin && location.hash === '#admin')
    return (
      <Suspense fallback={<p>Đang mở quản trị…</p>}>
        <Admin email={email} error={error} logout={() => void changeSession('logout', { email })} />
      </Suspense>
    );
  if (email)
    return (
      <AccountBar
        alert={error && <span role="alert">{error}</span>}
        actions={
          <section className="nav-group" aria-label="Tài khoản">
            <p>Tài khoản</p>
            <small className="drawer-email">{email}</small>
            {hosted && !admin && <Billing email={email} />}
            {admin && (
              <button
                className="nav-item"
                onClick={() => {
                  location.hash = 'admin';
                  location.reload();
                }}
              >
                <Icon name="settings" />
                Quản trị
              </button>
            )}
            <button
              className="nav-item"
              disabled={busy}
              onClick={() => void changeSession('logout', { email })}
            >
              <Icon name="arrow_back" />
              Đăng xuất
            </button>
          </section>
        }
      >
        <App />
      </AccountBar>
    );
  return (
    <main className={adminPage ? 'local-page account-entry' : 'sync-entry'}>
      <div className={adminPage ? 'admin-entry-shell' : 'sync-shell'}>
        {!adminPage && <SyncIdentity />}
        <section className={adminPage ? 'local-card' : 'local-card sync-login'}>
          {adminPage && (
            <div className="account-brand">
              <i>
                <Icon name="bolt" />
              </i>{' '}
              WorkoutSmart
            </div>
          )}
          {email === undefined ? (
            <>
              <h1>Đang kết nối</h1>
              {error && <button onClick={() => location.reload()}>Thử lại kết nối</button>}
            </>
          ) : (
            <>
              <h1>{adminPage ? 'Đăng nhập quản trị' : register ? 'Tạo tài khoản' : 'Đăng nhập'}</h1>
              <p className="account-caption">
                {adminPage
                  ? 'Quản lý thành viên, dịch vụ AI và hạn mức.'
                  : register
                    ? 'Tạo không gian riêng để lưu lịch tập và theo dõi tiến độ.'
                    : 'Tiếp tục lịch tập và theo dõi dinh dưỡng của bạn.'}
              </p>
              <ValidatedForm key={register ? 'register' : 'login'} onSubmit={submit}>
                <label>
                  Email
                  <input
                    name="email"
                    type="email"
                    autoCapitalize="none"
                    placeholder="ban@example.com"
                    autoComplete="username"
                    maxLength={254}
                    required
                  />
                </label>
                <PasswordField register={register} />

                <button className="primary" disabled={busy}>
                  {register ? 'Đăng ký' : 'Đăng nhập'}
                </button>
              </ValidatedForm>
              {adminPage ? (
                <a href="/" className="account-link">
                  Đăng nhập dành cho thành viên
                </a>
              ) : (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setRegister(!register);
                    setError('');
                  }}
                >
                  {register ? 'Đã có tài khoản' : 'Tạo tài khoản'}
                </button>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
      </div>
    </main>
  );
}
