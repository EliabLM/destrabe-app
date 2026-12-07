import { beforeEach, describe, expect, it, vi } from 'vitest';
import { captured } from './helpers/mockLogger';

vi.mock('../src/lib/logger', async (orig) =>
  (await import('./helpers/mockLogger')).withCapturedLogger(await orig()),
);

const prismaMock = vi.hoisted(() => ({
  verification: { deleteMany: vi.fn() },
  session: { deleteMany: vi.fn() },
}));
vi.mock('../src/lib/prisma', () => ({ prisma: prismaMock }));

import {
  purgeExpiredAuthRecords,
  startAuthCleanup,
} from '../src/jobs/authCleanup.job';

beforeEach(() => {
  vi.clearAllMocks();
  captured.clear();
});

describe('purgeExpiredAuthRecords', () => {
  it('borra Verification y Session con expiresAt anterior a ahora', async () => {
    prismaMock.verification.deleteMany.mockResolvedValue({ count: 2 });
    prismaMock.session.deleteMany.mockResolvedValue({ count: 3 });
    const now = new Date('2026-12-06T12:00:00Z');

    const result = await purgeExpiredAuthRecords(now);

    expect(result).toEqual({ verifications: 2, sessions: 3 });
    expect(prismaMock.verification.deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lt: now } },
    });
    expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lt: now } },
    });
  });

  it('registra con logger los conteos si borró algo', async () => {
    prismaMock.verification.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.session.deleteMany.mockResolvedValue({ count: 0 });
    await purgeExpiredAuthRecords();
    expect(captured.entries()).toContainEqual(
      expect.objectContaining({
        event: 'auth_cleanup',
        verifications: 1,
        sessions: 0,
      }),
    );
  });

  it('no escribe log si no había nada que borrar', async () => {
    prismaMock.verification.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.session.deleteMany.mockResolvedValue({ count: 0 });
    await purgeExpiredAuthRecords();
    expect(captured.entries()).toEqual([]);
  });
});

describe('startAuthCleanup', () => {
  it('corre al arrancar, registra el fallo con logger y stop espera la pasada', async () => {
    let finish: () => void = () => {};
    const run = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((r) => (finish = r)));
    const cleanup = startAuthCleanup(60_000, run);
    expect(run).toHaveBeenCalledTimes(1);

    let stopped = false;
    const stopping = cleanup.stop().then(() => (stopped = true));
    await new Promise((r) => setTimeout(r, 10));
    expect(stopped).toBe(false);
    finish();
    await stopping;
    expect(stopped).toBe(true);
  });

  it('un error se registra con logger.error', async () => {
    const run = vi.fn().mockRejectedValue(new Error('db caída'));
    const cleanup = startAuthCleanup(60_000, run);
    await cleanup.stop();
    expect(captured.entries()).toContainEqual(
      expect.objectContaining({ level: 50, event: 'auth_cleanup_failed' }),
    );
  });
});
