import type { Logger } from 'pino';

export interface PeriodicJob {
  /**
   * Cancela el intervalo y espera a que termine la ejecución en curso (si la
   * hay), para no cortar el trabajo a medias al apagar.
   */
  stop(): Promise<void>;
}

/**
 * Ejecuta `run` al arrancar y luego cada `intervalMs`. Si una ejecución sigue
 * en curso cuando llega la siguiente, la salta. Los errores se registran con
 * `log` (evento `failEvent`) y el trabajo continúa en el siguiente intervalo.
 */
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
  // No impide que el proceso termine (p. ej. al apagar el servidor).
  timer.unref();
  return {
    stop: async () => {
      clearInterval(timer);
      await current;
    },
  };
}
