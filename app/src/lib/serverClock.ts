const TOLERANCE_MS = 2_000;

let offsetMs = 0;

export function syncServerClock(date: unknown): void {
  const server = typeof date === 'string' ? Date.parse(date) : Number.NaN;
  if (Number.isNaN(server)) return;
  const next = server - Date.now();
  if (Math.abs(next - offsetMs) >= TOLERANCE_MS) offsetMs = next;
}

export function serverNow(): number {
  return Date.now() + offsetMs;
}
