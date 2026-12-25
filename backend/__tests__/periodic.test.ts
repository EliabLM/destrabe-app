import { describe, expect, it, vi } from 'vitest';
import pino from 'pino';
import { startPeriodicJob } from '../src/jobs/periodic';

describe('startPeriodicJob (#267)', () => {
  it('al detenerse corta la pasada en curso con su señal', async () => {
    let seen: AbortSignal | undefined;
    const run = vi.fn(
      (signal: AbortSignal) =>
        new Promise<void>((resolve) => {
          seen = signal;
          signal.addEventListener('abort', () => resolve());
        }),
    );
    const job = startPeriodicJob(
      60_000,
      run,
      pino({ level: 'silent' }),
      'fallo',
      'fallo',
    );

    await job.stop();

    expect(run).toHaveBeenCalledOnce();
    expect(seen?.aborted).toBe(true);
  });
});
