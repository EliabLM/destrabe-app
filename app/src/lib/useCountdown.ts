import { useEffect, useReducer } from 'react';
import { serverNow } from './serverClock';

export function useCountdown(dueAt: string | null | undefined): number | null {
  const [, tick] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    if (!dueAt) return;
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [dueAt]);

  return dueAt ? Math.max(0, Date.parse(dueAt) - serverNow()) : null;
}

export function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
