import React from 'react';
import ReactDOM from 'react-dom/client';
import ServiceGate from './account/ServiceGate';
import './assets/design/inter.css';
import './index.css';
import './workspace-ux.css';
import './member-ui.css';

if (location.hash !== '#admin') document.documentElement.classList.add('member-ui');
const root = ReactDOM.createRoot(document.getElementById('root')!);

root.render(
  <React.StrictMode>
    <ServiceGate />
  </React.StrictMode>,
);
