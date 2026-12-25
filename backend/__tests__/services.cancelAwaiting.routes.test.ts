import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

const m = vi.hoisted(() => ({
  session: vi.fn(),
  serviceFindUnique: vi.fn(),
  serviceFindUniqueOrThrow: vi.fn(),
  serviceUpdateMany: vi.fn(),
  operatorFindUnique: vi.fn(),
  paymentFindUnique: vi.fn(),
  paymentUpdateMany: vi.fn(),
  attemptUpdateMany: vi.fn(),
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

function service(status: string) {
  return {
    id: 'svc-1',
    status,
    client: { id: 'cp-1', userId: 'client-user' },
    assignedOperatorProfileId: 'op-a',
  };
}

const as = (id: string, role: string) =>
  m.session.mockResolvedValue({ user: { id, role } });
const patch = (status: string) =>
  request(createApp()).patch('/services/svc-1/status').send({ status });

beforeEach(() => {
  vi.resetAllMocks();
  m.serviceFindUnique.mockResolvedValue(service('AWAITING_PAYMENT'));
  m.serviceUpdateMany.mockResolvedValue({ count: 1 });
  m.paymentUpdateMany.mockResolvedValue({ count: 1 });
  m.transaction.mockImplementation(async (fn) =>
    fn({
      service: { updateMany: m.serviceUpdateMany },
      payment: { updateMany: m.paymentUpdateMany },
      paymentAttempt: { updateMany: m.attemptUpdateMany },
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

describe('cancelar un servicio por confirmar (#231)', () => {
  it('el dueño cancela sin flag: el pago queda FAILED y el servicio CANCELLED', async () => {
    as('client-user', 'CLIENT');

    const res = await patch('CANCELLED');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');
    expect(m.transaction).toHaveBeenCalledTimes(1);
    expect(m.paymentUpdateMany).toHaveBeenCalledWith({
      where: { serviceId: 'svc-1', status: { in: ['PENDING', 'FAILED'] } },
      data: { status: 'FAILED' },
    });
    expect(m.attemptUpdateMany).toHaveBeenCalledWith({
      where: { payment: { serviceId: 'svc-1' }, status: 'PENDING' },
      data: { status: 'CLOSED' },
    });
    expect(m.serviceUpdateMany).toHaveBeenCalledWith({
      where: { id: 'svc-1', status: 'AWAITING_PAYMENT' },
      data: { status: 'CANCELLED' },
    });
  });

  it('el pago se bloquea antes de cambiar el servicio', async () => {
    as('client-user', 'CLIENT');

    expect((await patch('CANCELLED')).status).toBe(200);
    expect(m.paymentUpdateMany.mock.invocationCallOrder[0]).toBeLessThan(
      m.serviceUpdateMany.mock.invocationCallOrder[0],
    );
  });

  it('si otra petición lo cambió antes (count 0) responde 409', async () => {
    as('client-user', 'CLIENT');
    m.serviceUpdateMany.mockResolvedValue({ count: 0 });

    expect((await patch('CANCELLED')).status).toBe(409);
  });

  it('el operador asignado no lo cancela: 403', async () => {
    as('op-a-user', 'OPERATOR');

    expect((await patch('CANCELLED')).status).toBe(403);
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });

  it('el operador asignado no lo completa: 409', async () => {
    as('op-a-user', 'OPERATOR');

    expect((await patch('COMPLETED')).status).toBe(409);
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });

  it.each([
    ['client-user', 'CLIENT'],
    ['admin-user', 'ADMIN'],
  ])('nadie lo pasa a ACTIVE por la API: %s', async (id, role) => {
    as(id, role);

    expect((await patch('ACTIVE')).status).toBeGreaterThanOrEqual(403);
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });

  it('otro cliente → 404', async () => {
    as('other-client', 'CLIENT');
    expect((await patch('CANCELLED')).status).toBe(404);
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });

  it('otro operador → 404', async () => {
    as('other-op-user', 'OPERATOR');
    expect((await patch('CANCELLED')).status).toBe(404);
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });
});

describe('un servicio ACTIVE ya está pagado (#231)', () => {
  it.each([
    ['client-user', 'CLIENT'],
    ['op-a-user', 'OPERATOR'],
  ])('%s no lo cancela', async (id, role) => {
    as(id, role);
    m.serviceFindUnique.mockResolvedValue(service('ACTIVE'));

    const res = await patch('CANCELLED');

    expect([403, 409]).toContain(res.status);
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
    expect(m.paymentUpdateMany).not.toHaveBeenCalled();
  });
});
