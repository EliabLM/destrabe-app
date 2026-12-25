import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

const m = vi.hoisted(() => ({
  session: vi.fn(),
  paymentFindUnique: vi.fn(),
  reopen: vi.fn(),
}));

vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession: m.session } },
  authHandler: vi.fn((_req, _res, next) => next()),
}));
vi.mock('../src/lib/prisma', () => ({
  prisma: { payment: { findUnique: m.paymentFindUnique } },
}));
vi.mock('../src/services/paymentSettlement', () => ({
  reopenFailedPayment: m.reopen,
  settlePendingPayment: vi.fn(),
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
  m.paymentFindUnique.mockResolvedValue(payment());
  m.reopen.mockResolvedValue(true);
});

describe('POST /payments/:id/retry (#81, #231)', () => {
  it('401 sin sesión', async () => {
    m.session.mockResolvedValue(null);
    expect((await retry()).status).toBe(401);
  });

  it('el dueño reabre el pago FAILED → PENDING sin el flag reintentoPago', async () => {
    as(OWNER);
    const res = await retry();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'pay-1', status: 'PENDING' });
    expect(m.reopen).toHaveBeenCalledWith('pay-1');
  });

  it.each(['PENDING', 'CONFIRMED'])(
    'pago %s → 409 ALREADY_PROCESSED',
    async (status) => {
      as(OWNER);
      m.paymentFindUnique.mockResolvedValue(payment(status));

      const res = await retry();

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('ALREADY_PROCESSED');
      expect(m.reopen).not.toHaveBeenCalled();
    },
  );

  it('409 si no se pudo reabrir: el servicio ya no está por confirmar o el pago cambió', async () => {
    as(OWNER);
    m.reopen.mockResolvedValue(false);

    const res = await retry();

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ALREADY_PROCESSED');
  });

  it('otro cliente → 404 sin tocar el pago', async () => {
    as('other-client');
    const res = await retry();

    expect(res.status).toBe(404);
    expect(m.reopen).not.toHaveBeenCalled();
  });

  it('operador → 404', async () => {
    as('op-user', 'OPERATOR');
    expect((await retry()).status).toBe(404);
    expect(m.reopen).not.toHaveBeenCalled();
  });

  it('pago inexistente → 404', async () => {
    as(OWNER);
    m.paymentFindUnique.mockResolvedValue(null);
    expect((await retry()).status).toBe(404);
  });
});
