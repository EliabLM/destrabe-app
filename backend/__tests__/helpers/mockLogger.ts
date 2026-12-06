import { Writable } from 'node:stream';
import type { Logger } from 'pino';

/**
 * Logger en memoria que sustituye al del proceso en una prueba (#66):
 *
 *   vi.mock('../src/lib/logger', async (orig) =>
 *     (await import('./helpers/mockLogger')).withCapturedLogger(await orig()),
 *   );
 *
 * Los módulos escriben con `logger.child({ module })`; la prueba lee
 * `captured.entries()` y `captured.text()`. No importa `logger.ts` (la prueba
 * lo reemplaza) y usa el `createLogger` real, con la misma redacción.
 */
// En `globalThis` porque `vi.resetModules()` vuelve a evaluar este módulo.
const store = globalThis as unknown as { __capturedLogLines?: string[] };
const lines = (store.__capturedLogLines ??= []);

export const captured = {
  text: () => lines.join('\n'),
  entries: () =>
    lines.map((line) => JSON.parse(line) as Record<string, unknown>),
  clear: () => {
    lines.length = 0;
  },
};

export function withCapturedLogger<
  T extends {
    createLogger: (o: { level: string; destination: Writable }) => Logger;
  },
>(actual: T) {
  const destination = new Writable({
    write(chunk, _encoding, done) {
      lines.push(...String(chunk).split('\n').filter(Boolean));
      done();
    },
  });
  return {
    ...actual,
    logger: actual.createLogger({ level: 'debug', destination }),
  };
}
