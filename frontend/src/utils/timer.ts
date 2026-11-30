/** Milliseconds to add to the local clock to match the server clock. */
export function serverClockOffset(serverNowIso: string, clientNow = Date.now()): number {
  const server = Date.parse(serverNowIso);
  return Number.isNaN(server) ? 0 : server - clientNow;
}

export function remainingSeconds(deadlineIso: string | null, offsetMs: number, clientNow = Date.now()): number | null {
  if (!deadlineIso) return null;
  return Math.max(0, Math.floor((Date.parse(deadlineIso) - (clientNow + offsetMs)) / 1000));
}

export function formatCountdown(seconds: number | null): string {
  if (seconds === null) return '--:--';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${pad(minutes)}:${pad(secs)}`;
}
