import { useEffect, useRef, useState, useCallback } from 'react';
import { useIsFocused } from '@react-navigation/native';

export function usePolling(
  fetcher: () => Promise<void>,
  intervalMs: number,
  enabled = true,
): { error: unknown } | null {
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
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
      setFailure(null);
    } catch (error) {
      setFailure({ error });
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

  return failure;
}
