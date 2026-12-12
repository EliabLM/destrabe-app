import type { Logger } from 'pino';

export interface PeriodicJob {
  stop(): Promise<void>;
}

export function startPeriodicJob(
  intervalMs: number,
  run: () => Promise<unknown>,
  log: Logger,
  failEvent: string,
  failMessage: string,
): PeriodicJob {
  let current: Promise<void> | undefined;
  const tick = () => {
    if (current) return;
    current = (async () => {
      try {
        await run();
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
      await current;
    },
  };
}
