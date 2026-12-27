import {enableOffline} from './SyncApp';
import { FormEvent, useEffect, useState } from 'react';
import App from '../App';
import './account.css';
import { AccountState, attachAccount, request } from './storage';

const sessionSignal = 'workoutsmart.account.changed';
export default function AccountApp() {
  const [email,setEmail] = useState<string | null>();
  const [register,setRegister] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  useEffect(() => {
    let active = true;
    request<AccountState>('state').then(state => {
      if (active) { attachAccount(state); setEmail(state.email); }
    }).catch(e => { if (active) { if (e.status === 401) setEmail(null); else setError('Không thể kết nối máy chủ.'); } });
    const changed = (event: StorageEvent) => { if (event.key === sessionSignal) location.reload(); };
    const restored = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    window.addEventListener('storage',changed);
    window.addEventListener('pageshow',restored);
    return () => { active = false; window.removeEventListener('storage',changed); window.removeEventListener('pageshow',restored); };
  },[]);
  async function changeSession(route: string, data: unknown) {
    setBusy(true); setError('');
    try {
      await request(route,data);
      try { localStorage.setItem(sessionSignal,crypto.randomUUID()); } finally { location.reload(); }
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void changeSession(register ? 'register' : 'login',{email:values.get('email'),password:values.get('password')});
  }
  if (email) return <><header className="web-account" aria-label="Tài khoản"><span>{email}</span><button className="secondary" onClick={()=>void enableOffline().catch(e=>setError(e.message))}>Bật ngoại tuyến</button><button className="secondary" disabled={busy} onClick={()=>void changeSession('logout',{email})}>Đăng xuất</button>{error && <span role="alert">{error}</span>}</header><App/></>;
  return <main className="local-page"><section className="local-card">
    <p className="eyebrow">WorkoutSmart</p>
    {email === undefined ? <><h1>Đang kết nối</h1>{error && <button onClick={()=>location.reload()}>Thử lại kết nối</button>}</> :
    <><h1>{register ? 'Tạo tài khoản' : 'Đăng nhập'}</h1>
    <form onSubmit={submit}><label>Email<input name="email" type="email" autoComplete="username" maxLength={254} required/></label>
    <label>Mật khẩu<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 12 : undefined} maxLength={256} required/></label>
    {register && <small>Mật khẩu cần ít nhất 12 ký tự.</small>}
    <button className="primary" disabled={busy}>{register ? 'Đăng ký' : 'Đăng nhập'}</button></form>
    <button type="button" className="secondary" disabled={busy} onClick={()=>{setRegister(!register);setError('');}}>{register ? 'Đã có tài khoản' : 'Tạo tài khoản'}</button></>}
    {error && <p role="alert">{error}</p>}
  </section></main>;
}
