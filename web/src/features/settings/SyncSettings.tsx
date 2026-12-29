import ValidatedForm from '../../components/ValidatedForm';
import { FormEvent, useEffect, useState } from 'react';
import { configureSync, disableSync, getSyncStatus, importSyncRecovery, isNativeSync, pickSyncFolder, retireSyncDevice, runSyncNow, SyncStatus } from '../../desktop/sync';

export default function SyncSettings() {
  const native = isNativeSync();
  const [status, setStatus] = useState<SyncStatus>();
  const [folder, setFolder] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [recoveryPassword,setRecoveryPassword]=useState('');
  const [packageJson, setPackageJson] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (native) getSyncStatus().then(setStatus).catch(error => setError(String(error.message ?? error)));
  }, [native]);

  async function act(action: () => Promise<SyncStatus | void>) {
    setBusy(true); setError('');
    try { const next = await action(); setStatus(next ?? await getSyncStatus()); }
    catch (error) { setError(String((error as Error).message ?? error)); }
    finally { setBusy(false); }
  }

  async function chooseFolder() {
    await act(async () => { const selected = await pickSyncFolder(); if (selected) setFolder(selected); });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    await act(async () => {
      const next = await configureSync(folder, passphrase);
      setPassphrase('');
      return next;
    });
  }

  if (!native) return <section className="panel">
    <h2>Dữ liệu trên nhiều thiết bị</h2>
    <p>Mở cùng địa chỉ WorkoutSmart trên máy tính hoặc điện thoại và đăng nhập cùng tài khoản để xem lịch tập, buổi tập và nhật ký ăn đã lưu.</p>
    <p>Nếu WorkoutSmart đang mở trên thiết bị khác, hãy tải lại trang đó để xem thay đổi mới nhất.</p>
  </section>;

  return <><header><p className="eyebrow">LOCAL-FIRST</p><h1>Đồng bộ thiết bị</h1><p className="muted">Envelope được mã hóa trước khi ghi vào thư mục đã chọn. Không sao chép SQLite, WAL hoặc SHM.</p></header>
    {error && <p role="alert" className="error">{error}</p>}
    <section className="panel sync-status-panel" aria-busy={busy}>
      <h2>Trạng thái</h2>
      <dl><dt>Đồng bộ</dt><dd>{status?.enabled ? 'Đang bật' : 'Đang tắt'}</dd><dt>Đang chờ publish</dt><dd>{status?.pendingCount ?? 0}</dd><dt>Chờ dữ liệu cha</dt><dd>{status?.pendingDependencyCount ?? 0}</dd><dt>Lần thành công gần nhất</dt><dd>{status?.lastSuccessUtc ? new Date(status.lastSuccessUtc).toLocaleString('vi-VN') : 'Chưa có'}</dd></dl>
      {status?.folderDisplayPath && <p><strong>Thư mục:</strong> {status.folderDisplayPath}</p>}
      {status?.lastErrorCode && <p role="status">Lỗi gần nhất: {status.lastErrorCode}</p>}
      <button className="primary" disabled={busy || !status?.manualSyncAvailable} onClick={() => act(runSyncNow)}>Đồng bộ ngay</button>
    </section>
    <section className="panel"><h2>Cấu hình thư mục và recovery</h2><ValidatedForm onSubmit={submit}>
      <label>Thư mục đã chọn<input value={folder} readOnly required placeholder="Chưa chọn thư mục" /></label>
      <button type="button" className="secondary" disabled={busy} onClick={chooseFolder}>Chọn thư mục…</button>
      <label>Mật khẩu recovery<input type="password" minLength={12} required autoComplete="new-password" value={passphrase} onChange={event => setPassphrase(event.target.value)} /></label><small className="hint">Ít nhất 12 ký tự. Ứng dụng không lưu mật khẩu này.</small>
      <button className="primary" disabled={busy || !folder}>Bật đồng bộ</button>
    </ValidatedForm></section>
    <section className="panel"><h2>Nhập gói recovery trên thiết bị mới</h2>
      <ValidatedForm check={()=>{
        try{const parsed=JSON.parse(packageJson); if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))return;}catch{/* Show localized feedback below. */}
        return {name:'recovery',message:'Dán nội dung gói JSON hợp lệ.'};
      }} onSubmit={()=>void act(async()=>{await importSyncRecovery(packageJson,recoveryPassword);setPackageJson('');setRecoveryPassword('');})}>
      <label>JSON recovery<textarea name="recovery" required spellCheck={false} value={packageJson} onChange={event => setPackageJson(event.target.value)} /></label>
      <label>Mật khẩu mở gói recovery<input required type="password" autoComplete="off" minLength={12} value={recoveryPassword} onChange={event=>setRecoveryPassword(event.target.value)}/></label>
      <button className="secondary" disabled={busy}>Nhập khóa recovery</button></ValidatedForm>
    </section>
    {status?.devices?.length ? <section className="panel"><h2>Thiết bị trong nhóm</h2><ul>{status.devices.map(device => <li key={device.deviceId}>
      <strong>{device.displayName}</strong> <span className="muted">{device.deviceId}{device.isLocal ? ' · Thiết bị này' : ''} · {device.status}</span>
      {!device.isLocal && device.status === 'active' && <button className="secondary" disabled={busy} onClick={() => {
        if (window.confirm(`Retire ${device.displayName}? Thiết bị này sẽ không thể đồng bộ lại.`)) act(async () => { await retireSyncDevice(device.deviceId); });
      }}>Retire thiết bị</button>}
    </li>)}</ul></section> : null}
    {status?.enabled && <section className="panel"><h2>Tắt đồng bộ</h2><button className="secondary" disabled={busy} onClick={() => act(() => disableSync(false))}>Tắt và giữ khóa thiết bị</button><button className="secondary" disabled={busy} onClick={() => act(() => disableSync(true))}>Tắt và xóa khóa thiết bị</button></section>}
  </>;
}
