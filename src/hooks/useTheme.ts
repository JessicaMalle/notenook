import { useCallback, useEffect, useState } from 'react';
import type { ThemeMode } from '@/types';

const STORAGE_KEY = 'notenook-color-scheme';

function applyMetaTheme(mode: ThemeMode) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const content = mode === 'system' ? 'light dark' : mode;
  if (meta) {
    meta.setAttribute('content', content);
  }
  try {
    localStorage.setItem(STORAGE_KEY, content);
  } catch {
    // Ignore storage quota errors
  }
}

export function useTheme(initialTheme: ThemeMode = 'dark') {
  const [theme, setThemeState] = useState<ThemeMode>(initialTheme);

  useEffect(() => {
    setThemeState(initialTheme);
    applyMetaTheme(initialTheme);
  }, [initialTheme]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    applyMetaTheme(next);
  }, []);

  return { theme, setTheme };
}
