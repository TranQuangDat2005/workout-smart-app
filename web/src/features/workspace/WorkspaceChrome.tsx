import { getAccountEmail } from '../../account/storage';
import { Wordmark } from '../../account/SyncIdentity';
import { createPortal } from 'react-dom';
import useDrawer from '../../components/useDrawer';
import { AccountMenu } from '../../account/AccountMenu';
import { ReactNode, useContext, useLayoutEffect, useEffect, useMemo, useState } from 'react';
import MaterialIcon, { type MaterialIconName } from '../../components/MaterialIcon';

export type WorkspaceView =
  | 'home'
  | 'schedule'
  | 'library'
  | 'muscles'
  | 'history'
  | 'workout-stats'
  | 'food-reference'
  | 'nutrition'
  | 'pantry'
  | 'statistics'
  | 'settings'
  | 'workout';
export type ChromeView = Exclude<WorkspaceView, 'workout'>;

const groups: Array<{
  label: string;
  items: Array<{ view: ChromeView; label: string; icon: MaterialIconName }>;
}> = [
  { label: 'Tổng quan', items: [{ view: 'home', label: 'Hôm nay', icon: 'home' }] },
  {
    label: 'Luyện tập',
    items: [
      { view: 'schedule', label: 'Lịch tập', icon: 'calendar_month' },
      { view: 'library', label: 'Kho bài tập', icon: 'fitness_center' },
      { view: 'muscles', label: 'Bản đồ cơ', icon: 'person' },
      { view: 'history', label: 'Lịch sử', icon: 'history' },
      { view: 'workout-stats', label: 'Thống kê tập', icon: 'trending_up' },
    ],
  },
  {
    label: 'Dinh dưỡng',
    items: [
      { view: 'nutrition', label: 'Thực đơn', icon: 'restaurant' },
      { view: 'pantry', label: 'Kho thực phẩm', icon: 'inventory_2' },
      { view: 'food-reference', label: 'Dữ liệu thực phẩm', icon: 'fact_check' },
      { view: 'statistics', label: 'Thống kê', icon: 'bar_chart' },
    ],
  },
  { label: 'Hệ thống', items: [{ view: 'settings', label: 'Cài đặt', icon: 'settings' }] },
];

const pageMeta: Record<ChromeView, { title: string; description: string }> = {
  home: {
    title: 'Tổng quan hôm nay',
    description: 'Kế hoạch, tiến độ và hành động ưu tiên của bạn.',
  },
  schedule: {
    title: 'Kế hoạch luyện tập',
    description: 'Chọn ngày để thay đổi kế hoạch hoặc mở lộ trình bốn tuần.',
  },
  muscles: { title: 'Bản đồ cơ', description: 'Chọn nhóm cơ để xem bài tập trong kho.' },
  library: { title: 'Kho bài tập', description: 'Tìm, tạo và quản lý bài tập.' },
  history: { title: 'Lịch sử', description: 'Xem lại buổi tập và dữ liệu đã ghi nhận.' },
  'workout-stats': {
    title: 'Thống kê tập luyện',
    description: 'Khối lượng, chuỗi tuần, kỷ lục cá nhân và cân nặng theo khoảng thời gian.',
  },
  nutrition: {
    title: 'Thực đơn',
    description: 'Lập kế hoạch theo ngày và ghi nhận những gì đã ăn.',
  },
  'food-reference': {
    title: 'Dữ liệu thực phẩm',
    description: 'Lưu thông tin trên nhãn để dùng cho kho và thực đơn.',
  },
  pantry: { title: 'Kho thực phẩm', description: 'Quản lý nguyên liệu và lập kế hoạch bữa ăn.' },
  statistics: {
    title: 'Lịch sử dinh dưỡng',
    description: 'Xem năng lượng và các chất dinh dưỡng đã ghi theo ngày.',
  },
  settings: { title: 'Cài đặt', description: 'Trợ lý AI và dữ liệu trên các thiết bị.' },
};

interface Props {
  view: ChromeView;
  profileName: string;
  assistantOpen: boolean;
  onViewChange: (view: ChromeView) => void;
  onToggleAssistant: () => void;
  onEditProfile: () => void;
  dayActions?: ReactNode;
  assistant?: ReactNode;
  workout?: ReactNode;
  children: ReactNode;
}

export default function WorkspaceChrome({
  view,
  profileName,
  assistantOpen,
  onViewChange,
  onToggleAssistant,
  onEditProfile,
  dayActions,
  assistant,
  workout,
  children,
}: Props) {
  const { menuOpen, wide, collapsed, dismiss, sidebarRef, trigger } =
    useDrawer('(min-width: 900px)');
  const account = useContext(AccountMenu);
  const register = account?.register;
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const inWorkout = !!workout;
  useLayoutEffect(() => {
    if (inWorkout || !register) return;
    setSlot(document.getElementById('workspace-menu-slot'));
    register(true);
    return () => register(false);
  }, [register, inWorkout]);
  const initials = useMemo(
    () =>
      profileName
        .trim()
        .split(/\s+/)
        .slice(-2)
        .map((part) => part[0]?.toUpperCase())
        .join('') || 'WS',
    [profileName],
  );
  const meta = pageMeta[view];

  useEffect(() => {
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
    document.querySelector('.premium-content')?.scrollTo?.(0, 0);
  }, [view, inWorkout]);
  const select = (next: ChromeView) => {
    if (menuOpen) dismiss();
    onViewChange(next);
  };
  const shellClass = workout
    ? 'workout-assistant-shell' + (assistantOpen ? ' chat-open' : '')
    : 'premium-shell' +
      (assistantOpen ? ' assistant-open' : '') +
      (wide && collapsed ? ' sidebar-collapsed' : '');
  const menuButton = (
    <button
      {...trigger}
      type="button"
      className="icon-button workspace-menu"
      aria-controls="workspace-navigation"
    >
      <MaterialIcon name="menu" />
    </button>
  );
  return (
    <>
      {!workout &&
        (slot ? (
          createPortal(menuButton, slot)
        ) : (
          <header className="workspace-toolbar">
            {menuButton}
            <Wordmark />
          </header>
        ))}
      <div className={shellClass} data-view={view}>
        {workout ?? (
          <>
            <aside
              ref={sidebarRef}
              id="workspace-navigation"
              className={`premium-sidebar ${menuOpen ? 'open' : ''}`}
              aria-label="Điều hướng chính"
            >
              <div className="brand-lockup">
                <Wordmark />
                {menuOpen && (
                  <button
                    className="icon-button sidebar-close"
                    type="button"
                    aria-label="Đóng điều hướng"
                    onClick={dismiss}
                  >
                    <MaterialIcon name="close" />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="assistant-launch"
                aria-expanded={assistantOpen}
                onClick={() => {
                  if (menuOpen) dismiss();
                  onToggleAssistant();
                }}
              >
                <span className="assistant-icon">
                  <MaterialIcon name="auto_awesome" />
                </span>
                <strong>Trợ lý AI</strong>
              </button>
              <nav className="premium-nav" aria-label="Điều hướng chính">
                {groups.map((group) => (
                  <section className="nav-group" aria-label={group.label} key={group.label}>
                    <p>{group.label}</p>
                    {group.items.map((item) => (
                      <button
                        type="button"
                        key={item.view}
                        data-view={item.view}
                        className={`nav-item ${view === item.view ? 'active' : ''}`}
                        aria-current={view === item.view ? 'page' : undefined}
                        onClick={() => select(item.view)}
                      >
                        <MaterialIcon name={item.icon} />
                        <span>{item.label}</span>
                        {view === item.view && <i aria-hidden="true" />}
                      </button>
                    ))}
                    {group.items[0].view === 'home' && dayActions && (
                      <div
                        className="drawer-commands"
                        onClick={(e) => {
                          if (menuOpen && (e.target as Element).closest('button')) dismiss();
                        }}
                      >
                        {dayActions}
                      </div>
                    )}
                  </section>
                ))}
              </nav>
              <div className="sidebar-footer">
                <button
                  type="button"
                  className="profile-card"
                  onClick={() => {
                    if (menuOpen) dismiss();
                    onEditProfile();
                  }}
                >
                  <span className="avatar">{initials}</span>
                  <span>
                    <strong>Sửa hồ sơ</strong>
                    <small>{profileName}</small>
                  </span>
                  <MaterialIcon name="person" />
                </button>
                {account && (
                  <div
                    className="drawer-commands"
                    onClick={(event) => {
                      if (
                        menuOpen &&
                        event.currentTarget.contains(event.target as Node) &&
                        (event.target as Element).closest('button')
                      )
                        dismiss();
                    }}
                  >
                    {account.actions}
                  </div>
                )}
              </div>
            </aside>
            {menuOpen && (
              <div className="navigation-backdrop" aria-hidden="true" onClick={dismiss} />
            )}
            <div className="premium-content">
              <section className="page-context" aria-labelledby="workspace-page-title">
                <div>
                  <h1 id="workspace-page-title">{meta.title}</h1>
                  {view !== 'home' && <p>{meta.description}</p>}
                </div>
                <span className="local-status">
                  <i />
                  {getAccountEmail() ? 'Dữ liệu tài khoản' : 'Dữ liệu trên thiết bị'}
                </span>
              </section>
              <main className="workspace-main" id="main-workspace">
                {children}
              </main>
            </div>
          </>
        )}
        {assistant}
      </div>
    </>
  );
}
