import { useEffect } from 'react';

export function useChatViewport(open: boolean) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!open || !viewport) return;
    const style = document.documentElement.style;
    const resize = () => {
      style.setProperty('--chat-height', viewport.height + 'px');
      style.setProperty('--chat-top', viewport.offsetTop + 'px');
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
      style.removeProperty('--chat-height');
      style.removeProperty('--chat-top');
    };
  }, [open]);
}
