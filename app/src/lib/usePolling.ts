import { useEffect, useRef, useCallback } from 'react';
import { useIsFocused } from '@react-navigation/native';

export function usePolling(
  fetcher: () => Promise<void>,
  intervalMs: number,
  enabled = true,
): void {
  const isFocused = useIsFocused();
  const busyRef = useRef(false);
  const savedFetcher = useRef(fetcher);

  useEffect(() => {
    savedFetcher.current = fetcher;
  }, [fetcher]);

  const tick = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await savedFetcher.current();
    } catch {
      // errors are the caller's responsibility
    } finally {
      busyRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled || !isFocused) return;

    tick();

    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [enabled, isFocused, intervalMs, tick]);
}
