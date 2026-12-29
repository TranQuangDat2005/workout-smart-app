import { useEffect, useState } from 'react';
import AccountApp from './AccountApp';
import { connectService } from './replica';

export default function ServiceGate() {
  const [status, setStatus] = useState<'connecting' | 'ready' | 'error'>('connecting');
  useEffect(() => {
    if (status !== 'connecting') return;
    let active = true;
    connectService().then(
      () => {
        if (active) setStatus('ready');
      },
      () => {
        if (active) setStatus('error');
      },
    );
    return () => {
      active = false;
    };
  }, [status]);
  if (status === 'ready') return <AccountApp />;
  return (
    <main className="sync-entry">
      {status === 'connecting' ? (
        <p role="status">Đang kết nối WorkoutSmart…</p>
      ) : (
        <section className="local-card sync-login">
          <h1>WorkoutSmart</h1>
          <p role="alert">Dịch vụ chưa sẵn sàng. Vui lòng kiểm tra kết nối hoặc thử lại sau.</p>
          <button className="primary" onClick={() => setStatus('connecting')}>
            Thử lại
          </button>
        </section>
      )}
    </main>
  );
}
