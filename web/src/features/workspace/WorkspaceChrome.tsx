import { isNativePersistence } from '../../desktop/documentStore';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import MaterialIcon, { type MaterialIconName } from '../../components/MaterialIcon';

export type WorkspaceView =
  | 'home'
  | 'schedule'
  | 'library'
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
    description: 'Sắp xếp lịch tuần và các campaign đang chờ.',
  },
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
  assistant,
  workout,
  children,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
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
    if (!menuOpen) return;
    const sidebar = sidebarRef.current;
    const focusable = Array.from(
      sidebar?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    );
    focusable[0]?.focus();
    const contain = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab' || !focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', contain);
    return () => window.removeEventListener('keydown', contain);
  }, [menuOpen]);

  const select = (next: ChromeView) => {
    onViewChange(next);
    setMenuOpen(false);
    if (menuOpen) menuButtonRef.current?.focus();
  };

  const shellClass = workout
    ? 'workout-assistant-shell' + (assistantOpen ? ' chat-open' : '')
    : 'premium-shell' + (assistantOpen ? ' assistant-open' : '');
  return (
    <div className={shellClass}>
      {workout ?? (
        <>
          <aside
            ref={sidebarRef}
            id="workspace-navigation"
            className={`premium-sidebar ${menuOpen ? 'open' : ''}`}
            aria-label="Điều hướng chính"
          >
            <div className="brand-lockup">
              <span className="brand-mark">
                <MaterialIcon name="bolt" />
              </span>
              <span>
                <strong>WorkoutSmart</strong>
              </span>
            </div>
            <nav className="premium-nav" aria-label="Điều hướng chính">
              {groups.map((group) => (
                <section className="nav-group" aria-label={group.label} key={group.label}>
                  <p>{group.label}</p>
                  {group.items.map((item) => (
                    <button
                      type="button"
                      key={item.view}
                      className={`nav-item ${view === item.view ? 'active' : ''}`}
                      aria-current={view === item.view ? 'page' : undefined}
                      onClick={() => select(item.view)}
                    >
                      <MaterialIcon name={item.icon} />
                      <span>{item.label}</span>
                      {view === item.view && <i aria-hidden="true" />}
                    </button>
                  ))}
                </section>
              ))}
            </nav>
            <div className="sidebar-footer">
              <button
                type="button"
                className={`assistant-launch ${assistantOpen ? 'active' : ''}`}
                aria-expanded={assistantOpen}
                onClick={onToggleAssistant}
              >
                <span className="assistant-icon">
                  <MaterialIcon name="auto_awesome" />
                </span>
                <span>
                  <strong>Trợ lý AI</strong>
                </span>
              </button>
              <button type="button" className="profile-card" onClick={onEditProfile}>
                <span className="avatar">{initials}</span>
                <span>
                  <strong>Sửa hồ sơ</strong>
                  <small>{profileName}</small>
                </span>
                <MaterialIcon name="person" />
              </button>
            </div>
          </aside>
          {menuOpen && (
            <button
              type="button"
              className="navigation-backdrop"
              aria-label="Đóng điều hướng"
              onClick={() => {
                setMenuOpen(false);
                menuButtonRef.current?.focus();
              }}
            />
          )}
          <div className="premium-content">
            <header className="mobile-topbar">
              <button
                ref={menuButtonRef}
                type="button"
                className="icon-button"
                aria-label="Mở điều hướng"
                aria-controls="workspace-navigation"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <MaterialIcon name="menu" />
              </button>
              <div>
                <strong>WorkoutSmart</strong>
              </div>
              <button
                type="button"
                className={`icon-button mobile-ai-button ${assistantOpen ? 'active' : ''}`}
                aria-label="Mở AI"
                aria-expanded={assistantOpen}
                onClick={onToggleAssistant}
              >
                <MaterialIcon name="auto_awesome" />
              </button>
            </header>
            <section className="page-context" aria-labelledby="workspace-page-title">
              <div>
                <h1 id="workspace-page-title">{meta.title}</h1>
                {view !== 'home' && <p>{meta.description}</p>}
              </div>
              <span className="local-status">
                <i />
                {isNativePersistence() ? 'Dữ liệu trên thiết bị' : 'Dữ liệu tài khoản'}
              </span>
            </section>
            <main className="workspace-main">{children}</main>
          </div>
        </>
      )}
      {assistant}
    </div>
  );
}
