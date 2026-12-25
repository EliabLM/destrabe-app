import { describe, it, expect } from 'vitest';
import {
  StubPaymentGateway,
  AlreadyProcessedError,
  PaymentGatewayError,
  type WebhookHeaders,
} from '../src/services/paymentGateway';
import { getPaymentGateway } from '../src/services/paymentFactory';

const VALID_TOKEN = 'test-webhook-token';
const NOTICE = {
  reference: 'reserva-1',
  transactionId: 'tx-1',
  amount: 20000,
  currency: 'COP',
  status: 'CONFIRMED',
};
const AUTH_HEADERS: WebhookHeaders = { 'x-webhook-token': VALID_TOKEN };

describe('StubPaymentGateway (REQ-005)', () => {
  const gateway = new StubPaymentGateway();

  it('initPayment returns deterministic gatewayPaymentId', async () => {
    const result = await gateway.initPayment({
      reference: 'pay-123',
      amount: 5000,
      currency: 'COP',
    });

    expect(result.gatewayPaymentId).toBe('stub-pay-123');
  });

  it('initPayment marks the payment as simulated without redirectUrl', async () => {
    const result = await gateway.initPayment({
      reference: 'pay-123',
      amount: 5000,
      currency: 'COP',
    });

    expect(result).toEqual({
      gatewayPaymentId: 'stub-pay-123',
      simulated: true,
    });
  });

  it('initPayment works with different id', async () => {
    const result = await gateway.initPayment({
      reference: 'pay-456',
      amount: 3000,
      currency: 'COP',
    });

    expect(result.gatewayPaymentId).toBe('stub-pay-456');
  });

  it.each(['CONFIRMED', 'FAILED'])(
    'processWebhook devuelve el aviso %s completo (#234)',
    async (status) => {
      const notice = { ...NOTICE, status };

      await expect(
        gateway.processWebhook({ ...notice, otro: 'dato' }, AUTH_HEADERS),
      ).resolves.toEqual(notice);
    },
  );

  it.each([
    undefined,
    {},
    { ...NOTICE, reference: '' },
    { ...NOTICE, transactionId: undefined },
    { ...NOTICE, amount: 200.5 },
    { ...NOTICE, amount: -1 },
    { ...NOTICE, amount: 3_000_000_000 },
    { ...NOTICE, currency: 'pesos' },
    { ...NOTICE, status: 'OTRO' },
  ])('processWebhook rechaza el aviso %j con 400 (#234)', async (body) => {
    await expect(
      gateway.processWebhook(body, AUTH_HEADERS),
    ).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });

  it('processWebhook throws 401 when X-Webhook-Token is missing', async () => {
    await expect(gateway.processWebhook(NOTICE)).rejects.toThrow(
      'Invalid webhook token',
    );
  });

  it('processWebhook throws 401 when X-Webhook-Token is wrong', async () => {
    await expect(
      gateway.processWebhook(NOTICE, { 'x-webhook-token': 'wrong-token' }),
    ).rejects.toThrow('Invalid webhook token');
  });

  it('processWebhook thrown error has status=401 and code=UNAUTHORIZED', async () => {
    await expect(
      gateway.processWebhook(NOTICE, { 'x-webhook-token': 'wrong-token' }),
    ).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
  });
});

describe('StubPaymentGateway.findTransactions (#237)', () => {
  it('no consulta nada y no da resultados', async () => {
    await expect(
      new StubPaymentGateway().findTransactions({
        reference: 'reserva-1',
        transactionId: 'tx-1',
      }),
    ).resolves.toEqual([]);
  });
});

describe('getPaymentGateway factory (REQ-005)', () => {
  it('returns StubPaymentGateway when gateway is stub', () => {
    const gateway = getPaymentGateway('stub');
    expect(gateway).toBeInstanceOf(StubPaymentGateway);
  });

  it('throws for unknown gateway', () => {
    expect(() => getPaymentGateway('unknown')).toThrow(
      'Unknown payment gateway',
    );
  });

  it('rechaza mercadopago, retirada en #235', () => {
    expect(() => getPaymentGateway('mercadopago')).toThrow(
      'Unknown payment gateway',
    );
  });
});

describe('AlreadyProcessedError', () => {
  it('has status=409, code="ALREADY_PROCESSED", and message', () => {
    const err = new AlreadyProcessedError('Payment already processed');
    expect(err).toBeInstanceOf(Error);
    expect(err.status).toBe(409);
    expect(err.code).toBe('ALREADY_PROCESSED');
    expect(err.message).toBe('Payment already processed');
  });

  it('uses default message when not provided', () => {
    const err = new AlreadyProcessedError();
    expect(err.message).toBe('Payment already processed');
  });
});

describe('PaymentGatewayError (#235)', () => {
  it('has status=502, code="PAYMENT_GATEWAY_ERROR", and message', () => {
    const err = new PaymentGatewayError('Gateway failure');
    expect(err).toBeInstanceOf(Error);
    expect(err.status).toBe(502);
    expect(err.code).toBe('PAYMENT_GATEWAY_ERROR');
    expect(err.message).toBe('Gateway failure');
  });

  it('uses default message when not provided', () => {
    const err = new PaymentGatewayError();
    expect(err.message).toBe('Payment gateway error');
  });

  it('accepts cause option', () => {
    const cause = new Error('underlying network error');
    const err = new PaymentGatewayError('Gateway failure', { cause });
    expect(err.cause).toBe(cause);
  });
});
