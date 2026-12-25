import type { Logger } from 'pino';

export interface PeriodicJob {
  stop(): Promise<void>;
}

export function startPeriodicJob(
  intervalMs: number,
  run: (signal: AbortSignal) => Promise<unknown>,
  log: Logger,
  failEvent: string,
  failMessage: string,
): PeriodicJob {
  const stopping = new AbortController();
  let current: Promise<void> | undefined;
  const tick = () => {
    if (current || stopping.signal.aborted) return;
    current = (async () => {
      try {
        await run(stopping.signal);
      } catch (err) {
        log.error({ event: failEvent, err }, failMessage);
      } finally {
        current = undefined;
      }
    })();
  };

  tick();
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return {
    stop: async () => {
      clearInterval(timer);
      stopping.abort();
      await current;
    },
  };
}
