import { describe, expect, it } from 'vitest';
import { formatCountdown, remainingSeconds, serverClockOffset } from './timer';

describe('mock exam timer', () => {
  it('follows the server clock even when the local clock is wrong', () => {
    const clientNow = Date.parse('2026-01-01T10:00:00Z');
    const offset = serverClockOffset('2026-01-01T10:05:00Z', clientNow); // local clock 5 min behind
    expect(offset).toBe(5 * 60_000);
    expect(remainingSeconds('2026-01-01T12:05:00Z', offset, clientNow)).toBe(120 * 60);
  });

  it('never goes below zero and formats hours', () => {
    expect(remainingSeconds('2026-01-01T09:00:00Z', 0, Date.parse('2026-01-01T10:00:00Z'))).toBe(0);
    expect(formatCountdown(7200)).toBe('2:00:00');
    expect(formatCountdown(65)).toBe('01:05');
    expect(formatCountdown(null)).toBe('--:--');
  });
});
