import SyncApp, { replicaEnabled } from './account/SyncApp';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { hydrateNativeDocuments, isNativePersistence } from './desktop/documentStore';
import AccountApp from './account/AccountApp';
import './assets/design/inter.css';
import './index.css';
import './workspace-ux.css';

const offline=replicaEnabled() && (location.hash!=='#admin'||'__TAURI_INTERNALS__' in window);
const root=ReactDOM.createRoot(document.getElementById('root')!);

hydrateNativeDocuments()
  .then(()=>root.render(<React.StrictMode>{isNativePersistence() ? <App/> : offline ? <SyncApp/> : <AccountApp/>}</React.StrictMode>))
  .catch((error:unknown)=>root.render(
    <main className="local-page">
      <section className="local-card">
        <h1>Không thể mở dữ liệu local</h1>
        <p role="alert">{String((error as Error).message??error)}</p>
        <button className="primary" onClick={()=>window.location.reload()}>Thử lại</button>
      </section>
    </main>,
  ));
