import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { configFlagStore, setFeatureFlagStore } from '../src/lib/featureFlags';
import { parseFeatureFlagsConfig } from '../src/lib/featureFlagsConfig';

/**
 * #81 — POST /payments/:id/retry con Prisma simulado (REQ-RP-001).
 * El flujo completo contra Postgres está en db/payments.retry.test.ts.
 */

const m = vi.hoisted(() => ({
  session: vi.fn(),
  paymentFindUnique: vi.fn(),
  paymentUpdateMany: vi.fn(),
}));

vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession: m.session } },
  authHandler: vi.fn((_req, _res, next) => next()),
}));
vi.mock('../src/lib/prisma', () => ({
  prisma: {
    payment: {
      findUnique: m.paymentFindUnique,
      updateMany: m.paymentUpdateMany,
    },
  },
}));

const OWNER = 'client-user';

function as(id: string, role = 'CLIENT') {
  m.session.mockResolvedValue({ user: { id, role } });
}

function payment(status = 'FAILED') {
  return {
    id: 'pay-1',
    status,
    service: { id: 'svc-1', client: { id: 'cp-1', userId: OWNER } },
  };
}

const retry = () => request(createApp()).post('/payments/pay-1/retry');

beforeEach(() => {
  vi.resetAllMocks();
  setFeatureFlagStore(
    configFlagStore(
      parseFeatureFlagsConfig(
        `{"reintentoPago":{"mode":"allowlist","users":["${OWNER}","other-client","op-user"]}}`,
      ),
    ),
  );
  m.paymentFindUnique.mockResolvedValue(payment());
  m.paymentUpdateMany.mockResolvedValue({ count: 1 });
});

afterEach(() => setFeatureFlagStore(configFlagStore({})));

describe('POST /payments/:id/retry (#81)', () => {
  it('401 sin sesión', async () => {
    m.session.mockResolvedValue(null);
    expect((await retry()).status).toBe(401);
  });

  it('el dueño reabre el pago FAILED → PENDING', async () => {
    as(OWNER);
    const res = await retry();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'pay-1', status: 'PENDING' });
    expect(m.paymentUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'pay-1',
        status: 'FAILED',
        service: { status: 'ACTIVE' },
      },
      data: { status: 'PENDING', mpPaymentId: null },
    });
  });

  it.each(['PENDING', 'CONFIRMED'])(
    'pago %s → 409 ALREADY_PROCESSED',
    async (status) => {
      as(OWNER);
      m.paymentFindUnique.mockResolvedValue(payment(status));

      const res = await retry();

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('ALREADY_PROCESSED');
      expect(m.paymentUpdateMany).not.toHaveBeenCalled();
    },
  );

  it('409 si otro proceso lo cambió entre la lectura y la escritura', async () => {
    as(OWNER);
    m.paymentUpdateMany.mockResolvedValue({ count: 0 });

    const res = await retry();

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ALREADY_PROCESSED');
  });

  it('409 si el servicio se canceló (la escritura exige ACTIVE)', async () => {
    as(OWNER);
    m.paymentUpdateMany.mockImplementation(async ({ where }) => ({
      count: where.service?.status === 'ACTIVE' ? 0 : 1,
    }));

    const res = await retry();

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ALREADY_PROCESSED');
  });

  it('otro cliente → 404 sin tocar el pago', async () => {
    as('other-client');
    const res = await retry();

    expect(res.status).toBe(404);
    expect(m.paymentUpdateMany).not.toHaveBeenCalled();
  });

  it('operador → 404', async () => {
    as('op-user', 'OPERATOR');
    expect((await retry()).status).toBe(404);
    expect(m.paymentUpdateMany).not.toHaveBeenCalled();
  });

  it('pago inexistente → 404', async () => {
    as(OWNER);
    m.paymentFindUnique.mockResolvedValue(null);
    expect((await retry()).status).toBe(404);
  });

  it('flag apagado → 404 sin consultar el pago', async () => {
    as(OWNER);
    setFeatureFlagStore(configFlagStore({}));

    const res = await retry();

    expect(res.status).toBe(404);
    expect(m.paymentFindUnique).not.toHaveBeenCalled();
  });
});
