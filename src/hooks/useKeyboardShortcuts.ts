import { useEffect } from 'react';

interface ShortcutHandlers {
  onCommandPalette: () => void;
  onQuickCapture: () => void;
  onOpenDump: () => void;
  onOpenTasks: () => void;
  onSync: () => void;
  onSaveNow: () => void;
  onCycleViewMode: () => void;
}

export function useKeyboardShortcuts(handlers: ShortcutHandlers) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'k' && !e.shiftKey) {
        e.preventDefault();
        handlers.onCommandPalette();
      } else if (key === 'n' && e.shiftKey) {
        e.preventDefault();
        handlers.onQuickCapture();
      } else if (key === 'd' && e.shiftKey) {
        e.preventDefault();
        handlers.onOpenDump();
      } else if (key === 't' && e.shiftKey) {
        e.preventDefault();
        handlers.onOpenTasks();
      } else if (key === 's' && e.shiftKey) {
        e.preventDefault();
        handlers.onSync();
      } else if (key === 's' && !e.shiftKey) {
        e.preventDefault();
        handlers.onSaveNow();
      } else if (key === 'e' && !e.shiftKey) {
        e.preventDefault();
        handlers.onCycleViewMode();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlers]);
}
