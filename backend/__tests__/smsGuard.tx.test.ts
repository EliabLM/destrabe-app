import { beforeEach, describe, expect, it, vi } from 'vitest';
import { captured } from './helpers/mockLogger';

/**
 * DCC-05 (revisión): ante una ráfaga, si la transacción de conteo agota
 * `maxWait`/`timeout` (Prisma P2028), la respuesta es 503 y nunca 500.
 */

const { transactionMock } = vi.hoisted(() => ({ transactionMock: vi.fn() }));
vi.mock('../src/lib/prisma', () => ({
  prisma: { $transaction: transactionMock },
}));

vi.mock('../src/lib/logger', async (orig) =>
  (await import('./helpers/mockLogger')).withCapturedLogger(await orig()),
);

import { Prisma } from '@prisma/client';
import { reserveSmsSend, SMS_TX_OPTIONS } from '../src/lib/smsGuard';

describe('reserveSmsSend — tiempos de espera de la transacción', () => {
  beforeEach(() => captured.clear());

  it('fija maxWait y timeout explícitos', async () => {
    transactionMock.mockResolvedValueOnce(null);
    await reserveSmsSend('+573001234567', '203.0.113.7');
    expect(SMS_TX_OPTIONS).toEqual({ maxWait: 5_000, timeout: 10_000 });
    expect(transactionMock).toHaveBeenCalledWith(
      expect.any(Function),
      SMS_TX_OPTIONS,
    );
  });

  it('P2028 (timeout de transacción) → 503 SMS_TEMPORARILY_UNAVAILABLE', async () => {
    transactionMock.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError(
        'Transaction API error: Unable to start a transaction in the given time.',
        { code: 'P2028', clientVersion: 'test' },
      ),
    );
    await expect(
      reserveSmsSend('+573001234567', '203.0.113.7'),
    ).rejects.toMatchObject({
      statusCode: 503,
      body: expect.objectContaining({ code: 'SMS_TEMPORARILY_UNAVAILABLE' }),
    });
    // #66: aviso JSON con el teléfono enmascarado.
    expect(captured.entries()).toEqual([
      expect.objectContaining({
        level: 40,
        module: 'smsGuard',
        phoneMasked: '+57******4567',
      }),
    ]);
    expect(captured.text()).not.toContain('+573001234567');
  });

  it('tope diario → aviso JSON sin el teléfono completo', async () => {
    transactionMock.mockResolvedValueOnce('DAILY_CAP');
    await expect(
      reserveSmsSend('+573001234567', '203.0.113.7'),
    ).rejects.toMatchObject({ statusCode: 503 });
    expect(captured.entries()).toEqual([
      expect.objectContaining({
        level: 40,
        module: 'smsGuard',
        phoneMasked: '+57******4567',
        dailyCap: expect.any(Number),
      }),
    ]);
    expect(captured.text()).not.toContain('+573001234567');
  });

  it('otros errores de BD no se disfrazan de límite', async () => {
    transactionMock.mockRejectedValueOnce(new Error('db down'));
    await expect(
      reserveSmsSend('+573001234567', '203.0.113.7'),
    ).rejects.toThrow('db down');
  });
});
