import { useCallback, useEffect, useState } from 'react';
import { applyTheme, readSavedTheme, resolveTheme, saveTheme, Theme, THEME_KEY } from '../utils/theme';

const systemLight = () => window.matchMedia('(prefers-color-scheme: light)');
const current = () => resolveTheme(readSavedTheme(), systemLight().matches);

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current);

  // Follow the system while nothing is saved, and other tabs when they change the theme.
  useEffect(() => {
    const system = systemLight();
    const sync = () => setTheme(current());
    const onStorage = (event: StorageEvent) => { if (event.key === THEME_KEY) sync(); };
    system.addEventListener('change', sync);
    window.addEventListener('storage', onStorage);
    return () => { system.removeEventListener('change', sync); window.removeEventListener('storage', onStorage); };
  }, []);
  useEffect(() => applyTheme(theme), [theme]);

  const toggle = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    saveTheme(next); setTheme(next);
  }, [theme]);
  return { theme, toggle };
}
