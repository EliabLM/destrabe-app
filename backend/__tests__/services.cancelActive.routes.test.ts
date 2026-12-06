import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { configFlagStore, setFeatureFlagStore } from '../src/lib/featureFlags';
import { parseFeatureFlagsConfig } from '../src/lib/featureFlagsConfig';

/**
 * #81 — PATCH /services/:id/status → CANCELLED sobre un servicio ACTIVE sin
 * pago confirmado (REQ-RP-002), con Prisma simulado. El flujo completo está
 * en db/payments.retry.test.ts.
 */

const m = vi.hoisted(() => ({
  session: vi.fn(),
  serviceFindUnique: vi.fn(),
  serviceFindUniqueOrThrow: vi.fn(),
  serviceUpdateMany: vi.fn(),
  serviceUpdate: vi.fn(),
  operatorFindUnique: vi.fn(),
  paymentFindUnique: vi.fn(),
  paymentUpdateMany: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession: m.session } },
  authHandler: vi.fn((_req, _res, next) => next()),
}));
vi.mock('../src/lib/prisma', () => ({
  prisma: {
    service: {
      findUnique: m.serviceFindUnique,
      findUniqueOrThrow: m.serviceFindUniqueOrThrow,
      updateMany: m.serviceUpdateMany,
      update: m.serviceUpdate,
    },
    operatorProfile: { findUnique: m.operatorFindUnique },
    payment: {
      findUnique: m.paymentFindUnique,
      updateMany: m.paymentUpdateMany,
    },
    $transaction: m.transaction,
  },
}));
vi.mock('../src/lib/notifications', () => ({ notifyClient: vi.fn() }));

const active = {
  id: 'svc-1',
  status: 'ACTIVE',
  client: { id: 'cp-1', userId: 'client-user' },
  assignedOperatorProfileId: 'op-a',
};

const as = (id: string, role: string) =>
  m.session.mockResolvedValue({ user: { id, role } });
const cancel = () =>
  request(createApp())
    .patch('/services/svc-1/status')
    .send({ status: 'CANCELLED' });

beforeEach(() => {
  vi.resetAllMocks();
  setFeatureFlagStore(
    configFlagStore(
      parseFeatureFlagsConfig(
        '{"reintentoPago":{"mode":"allowlist","users":["client-user","op-a-user","other-client","other-op-user"]}}',
      ),
    ),
  );
  m.serviceFindUnique.mockResolvedValue(active);
  m.serviceUpdateMany.mockResolvedValue({ count: 1 });
  m.paymentUpdateMany.mockResolvedValue({ count: 0 });
  m.transaction.mockImplementation(async (fn) =>
    fn({
      service: { updateMany: m.serviceUpdateMany },
      payment: { updateMany: m.paymentUpdateMany },
    }),
  );
  m.serviceFindUniqueOrThrow.mockResolvedValue({
    id: 'svc-1',
    status: 'CANCELLED',
  });
  m.operatorFindUnique.mockImplementation(async ({ where }) => ({
    id: where.userId === 'op-a-user' ? 'op-a' : 'op-b',
  }));
});

afterEach(() => setFeatureFlagStore(configFlagStore({})));

describe('cancelar un servicio ACTIVE (#81)', () => {
  it('el dueño cancela y la escritura condiciona estado y pago', async () => {
    as('client-user', 'CLIENT');
    m.paymentFindUnique.mockResolvedValue({ status: 'FAILED' });

    const res = await cancel();

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');
    expect(m.serviceUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'svc-1',
        status: 'ACTIVE',
        payment: { isNot: { status: 'CONFIRMED' } },
      },
      data: { status: 'CANCELLED' },
    });
  });

  it('el pago PENDING pasa a FAILED en la misma transacción', async () => {
    as('client-user', 'CLIENT');
    m.paymentFindUnique.mockResolvedValue({ status: 'PENDING' });

    const res = await cancel();

    expect(res.status).toBe(200);
    expect(m.transaction).toHaveBeenCalledTimes(1);
    expect(m.paymentUpdateMany).toHaveBeenCalledWith({
      where: { serviceId: 'svc-1', status: 'PENDING' },
      data: { status: 'FAILED' },
    });
  });

  it('#23: el pago se bloquea antes de cambiar el servicio', async () => {
    as('client-user', 'CLIENT');
    m.paymentFindUnique.mockResolvedValue({ status: 'PENDING' });

    expect((await cancel()).status).toBe(200);
    // Si una confirmación entra entre las dos escrituras, la fila del pago ya
    // está bloqueada por esta transacción: no puede quedar CANCELLED+CONFIRMED.
    expect(m.paymentUpdateMany.mock.invocationCallOrder[0]).toBeLessThan(
      m.serviceUpdateMany.mock.invocationCallOrder[0],
    );
  });

  it('si la escritura del servicio falla (count 0) responde 409', async () => {
    as('client-user', 'CLIENT');
    m.paymentFindUnique.mockResolvedValue({ status: 'PENDING' });
    m.serviceUpdateMany.mockResolvedValue({ count: 0 });

    // La transacción se revierte: el pago no queda FAILED.
    expect((await cancel()).status).toBe(409);
  });

  it('el operador asignado cancela', async () => {
    as('op-a-user', 'OPERATOR');
    m.paymentFindUnique.mockResolvedValue({ status: 'FAILED' });
    expect((await cancel()).status).toBe(200);
  });

  it('pago CONFIRMED → 409 y no escribe', async () => {
    as('client-user', 'CLIENT');
    m.paymentFindUnique.mockResolvedValue({ status: 'CONFIRMED' });

    const res = await cancel();

    expect(res.status).toBe(409);
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });

  it('409 si el pago se confirmó entre la lectura y la escritura', async () => {
    as('client-user', 'CLIENT');
    m.paymentFindUnique.mockResolvedValue({ status: 'FAILED' });
    m.serviceUpdateMany.mockResolvedValue({ count: 0 });

    expect((await cancel()).status).toBe(409);
  });

  it('otro cliente → 404', async () => {
    as('other-client', 'CLIENT');
    expect((await cancel()).status).toBe(404);
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });

  it('otro operador → 404', async () => {
    as('other-op-user', 'OPERATOR');
    expect((await cancel()).status).toBe(404);
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });

  it('con el flag apagado el dueño recibe 409 como antes', async () => {
    as('client-user', 'CLIENT');
    setFeatureFlagStore(configFlagStore({}));
    m.paymentFindUnique.mockResolvedValue({ status: 'FAILED' });

    expect((await cancel()).status).toBe(409);
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });
});
