import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export default function useDrawer(query: string) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [wide, setWide] = useState(() => window.matchMedia?.(query).matches ?? false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  function dismiss() {
    setMenuOpen(false);
    menuButtonRef.current?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    const media = window.matchMedia?.(query);
    const resize = () => {
      setWide(Boolean(media?.matches));
      setMenuOpen(false);
    };
    media?.addEventListener?.('change', resize);
    return () => media?.removeEventListener?.('change', resize);
  }, [query]);
  useEffect(() => {
    if (!menuOpen) return;
    const sidebar = sidebarRef.current;
    const buttons = () =>
      Array.from(
        sidebar?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    buttons()[0]?.focus();
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        dismiss();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = buttons();
      const first = items[0],
        last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [menuOpen]);
  return {
    menuOpen,
    wide,
    collapsed,
    dismiss,
    sidebarRef,
    trigger: {
      ref: menuButtonRef,
      'aria-expanded': wide ? !collapsed : menuOpen,
      'aria-label': wide && !collapsed ? 'Thu gọn điều hướng' : 'Mở điều hướng',
      onClick: () => (wide ? setCollapsed((v) => !v) : setMenuOpen(true)),
    },
  };
}
