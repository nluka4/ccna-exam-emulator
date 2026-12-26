export type Theme = 'light' | 'dark';

/** The script in index.html reads the same key before the first paint. */
export const THEME_KEY = 'ccna-theme';
const PAGE_COLOR: Record<Theme, string> = { light: '#e9edf3', dark: '#0a0d14' };

/** A saved choice wins; until there is one, the app follows the system. */
export function resolveTheme(saved: string | null, systemLight: boolean): Theme {
  if (saved === 'light' || saved === 'dark') return saved;
  return systemLight ? 'light' : 'dark';
}

export function readSavedTheme(): string | null {
  try { return localStorage.getItem(THEME_KEY); } catch { return null; }
}

export function saveTheme(theme: Theme) {
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* Private windows can refuse storage; the theme still applies. */ }
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE_COLOR[theme]);
}
