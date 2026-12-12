import { Writable } from 'node:stream';
import type { Logger } from 'pino';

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
