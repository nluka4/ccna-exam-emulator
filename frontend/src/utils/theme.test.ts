import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { resolveTheme, THEME_KEY } from './theme';

describe('theme', () => {
  it('uses the saved choice, whatever the system prefers', () => {
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
  });

  it('follows the system until a theme is chosen', () => {
    expect(resolveTheme(null, true)).toBe('light');
    expect(resolveTheme(null, false)).toBe('dark');
    expect(resolveTheme('purple', false)).toBe('dark');
  });

  it('uses the same storage key before the first paint', () => {
    expect(readFileSync('index.html', 'utf8')).toContain(`'${THEME_KEY}'`);
  });
});
