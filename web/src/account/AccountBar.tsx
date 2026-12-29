import { useRef, useState, type ReactNode } from 'react';
import Icon from '../components/MaterialIcon';
import { Wordmark } from './SyncIdentity';

import { AccountMenu } from './AccountMenu';

export default function AccountBar({
  children,
  actions,
  alert,
}: {
  children: ReactNode;
  actions: ReactNode;
  alert?: ReactNode;
}) {
  const [mounted, register] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <AccountMenu.Provider value={{ actions, register }}>
      <header className="web-account" aria-label="Tài khoản">
        <span id="workspace-menu-slot" />
        {!mounted && (
          <button
            type="button"
            className="icon-button workspace-menu"
            aria-label="Mở menu tài khoản"
            aria-haspopup="dialog"
            onClick={() => dialog.current?.showModal()}
          >
            <Icon name="menu" />
          </button>
        )}
        <Wordmark />
        {alert}
      </header>
      {!mounted && (
        <dialog
          className="account-drawer"
          ref={dialog}
          aria-label="Tài khoản"
          onClick={(event) => {
            if (event.target === event.currentTarget || (event.target as Element).closest('button'))
              dialog.current?.close();
          }}
        >
          <div className="brand-lockup">
            <Wordmark />
            <button
              className="icon-button"
              aria-label="Đóng menu tài khoản"
              onClick={() => dialog.current?.close()}
            >
              <Icon name="close" />
            </button>
          </div>
          {actions}
        </dialog>
      )}
      {children}
    </AccountMenu.Provider>
  );
}
