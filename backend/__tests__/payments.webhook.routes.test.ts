import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { PaymentGatewayError } from '../src/services/paymentGateway';

const m = vi.hoisted(() => ({ processWebhook: vi.fn() }));

vi.mock('../src/services/paymentFactory', () => ({
  getPaymentGateway: () => ({ processWebhook: m.processWebhook }),
}));
vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession: vi.fn() } },
  authHandler: vi.fn((_req, _res, next) => next()),
}));
vi.mock('../src/lib/prisma', () => ({ prisma: {} }));

const webhook = () => request(createApp()).post('/payments/webhook').send({});

function gatewayFails(status: number, code: string, message: string) {
  m.processWebhook.mockRejectedValue(
    Object.assign(new Error(message), { status, code }),
  );
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('POST /payments/webhook: errores de la pasarela (#167)', () => {
  it.each([
    [401, 'UNAUTHORIZED', 'UNAUTHORIZED'],
    [401, 'INVALID_SIGNATURE', 'UNAUTHORIZED'],
    [404, 'NOT_FOUND', 'NOT_FOUND'],
    [400, 'VALIDATION_ERROR', 'VALIDATION_ERROR'],
  ])('%i %s responde code %s y su mensaje', async (status, thrown, code) => {
    gatewayFails(status, thrown, 'detalle de la pasarela');

    const res = await webhook();

    expect(res.status).toBe(status);
    expect(res.body).toEqual({ error: 'detalle de la pasarela', code });
  });

  it('un 502 pasa por errorHandler', async () => {
    m.processWebhook.mockRejectedValue(new PaymentGatewayError('dato interno'));

    const res = await webhook();

    expect(res.status).toBe(502);
    expect(res.body).toEqual({
      error: 'Internal Server Error',
      code: 'PAYMENT_GATEWAY_ERROR',
      requestId: expect.any(String),
    });
  });
});
