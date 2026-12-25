import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StubPaymentGateway } from '../src/services/paymentGateway';

const timingSafeEqual = vi.hoisted(() => vi.fn());
vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>();
  timingSafeEqual.mockImplementation(actual.timingSafeEqual);
  return { ...actual, timingSafeEqual };
});

const BODY = {
  reference: 'reserva-1',
  transactionId: 'tx-1',
  amount: 20000,
  currency: 'COP',
  status: 'CONFIRMED',
};
const gateway = new StubPaymentGateway();

beforeEach(() => {
  timingSafeEqual.mockClear();
});

describe('StubPaymentGateway — token del webhook', () => {
  it('compara el token con timingSafeEqual', async () => {
    await gateway.processWebhook(BODY, {
      'x-webhook-token': 'test-webhook-token',
    });
    expect(timingSafeEqual).toHaveBeenCalledTimes(1);
  });

  it.each(['x', 'test-webhook-tokeN', 'test-webhook-token-mas-largo'])(
    'token distinto (%s) → 401 sin lanzar otro error',
    async (token) => {
      await expect(
        gateway.processWebhook(BODY, { 'x-webhook-token': token }),
      ).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
      expect(timingSafeEqual).toHaveBeenCalledTimes(1);
    },
  );
});
