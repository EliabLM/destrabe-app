import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  reopenFailedPayment,
  settlePendingPayment,
} from '../src/services/paymentSettlement';
import { ConflictError } from '../src/lib/errors';

const m = vi.hoisted(() => ({
  updateMany: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  serviceUpdateMany: vi.fn(),
  serviceFindUnique: vi.fn(),
  queryRaw: vi.fn(),
}));

vi.mock('../src/lib/prisma', () => {
  const tx = {
    payment: {
      updateMany: m.updateMany,
      findUnique: m.findUnique,
      update: m.update,
    },
    service: {
      updateMany: m.serviceUpdateMany,
      findUnique: m.serviceFindUnique,
    },
    $queryRaw: m.queryRaw,
  };
  return {
    prisma: {
      ...tx,
      $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});

beforeEach(() => {
  vi.resetAllMocks();
  m.findUnique.mockResolvedValue({
    serviceId: 'svc-1',
    service: {
      assignedOperatorProfileId: 'op-1',
      client: { userId: 'client-user' },
    },
  });
  m.queryRaw.mockResolvedValue([{ deletedAt: null }]);
  m.serviceUpdateMany.mockResolvedValue({ count: 1 });
});

describe('settlePendingPayment', () => {
  it('confirma un pago PENDING, activa el servicio por confirmar y devuelve true', async () => {
    m.updateMany.mockResolvedValue({ count: 1 });

    await expect(settlePendingPayment('pay-1', 'CONFIRMED')).resolves.toBe(
      true,
    );
    expect(m.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'pay-1',
        status: 'PENDING',
        dueAt: { gt: expect.any(Date) },
      },
      data: { status: 'CONFIRMED' },
    });
    expect(m.serviceUpdateMany).toHaveBeenCalledWith({
      where: { id: 'svc-1', status: 'AWAITING_PAYMENT' },
      data: { status: 'ACTIVE' },
    });
  });

  it('bloquea las cuentas del cliente y del operador antes del pago', async () => {
    const order: string[] = [];
    m.queryRaw.mockImplementation(async () => {
      order.push('cuentas');
      return [{ deletedAt: null }];
    });
    m.updateMany.mockImplementation(async () => {
      order.push('pago');
      return { count: 1 };
    });
    m.serviceUpdateMany.mockImplementation(async () => {
      order.push('servicio');
      return { count: 1 };
    });

    await settlePendingPayment('pay-1', 'CONFIRMED');

    expect(order).toEqual(['cuentas', 'pago', 'servicio']);
  });

  it('si el servicio ya no está por confirmar lanza un conflicto', async () => {
    m.updateMany.mockResolvedValue({ count: 1 });
    m.serviceUpdateMany.mockResolvedValue({ count: 0 });

    await expect(
      settlePendingPayment('pay-1', 'CONFIRMED'),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('un servicio sin operador no se confirma', async () => {
    m.findUnique.mockResolvedValue({
      serviceId: 'svc-1',
      service: {
        assignedOperatorProfileId: null,
        client: { userId: 'client-user' },
      },
    });

    await expect(
      settlePendingPayment('pay-1', 'CONFIRMED'),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it('al rechazar solo cambia el estado del pago', async () => {
    m.updateMany.mockResolvedValue({ count: 1 });

    await settlePendingPayment('pay-1', 'FAILED');

    expect(m.updateMany).toHaveBeenCalledWith({
      where: { id: 'pay-1', status: 'PENDING' },
      data: { status: 'FAILED' },
    });
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });

  it('devuelve false si el pago ya no estaba PENDING', async () => {
    m.updateMany.mockResolvedValue({ count: 0 });

    await expect(settlePendingPayment('pay-1', 'CONFIRMED')).resolves.toBe(
      false,
    );
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });

  it('devuelve false si el pago no existe', async () => {
    m.findUnique.mockResolvedValue(null);

    await expect(settlePendingPayment('pay-1', 'CONFIRMED')).resolves.toBe(
      false,
    );
  });
});

const inTenMinutes = () => new Date(Date.now() + 600_000);

describe('reopenFailedPayment (#81, #231)', () => {
  it('devuelve false si la hora límite ya pasó (#233)', async () => {
    m.queryRaw.mockResolvedValue([
      { status: 'FAILED', serviceId: 'svc-1', dueAt: new Date(Date.now() - 1) },
    ]);
    m.serviceFindUnique.mockResolvedValue({ status: 'AWAITING_PAYMENT' });

    await expect(reopenFailedPayment('pay-1')).resolves.toBe(false);
    expect(m.update).not.toHaveBeenCalled();
  });

  it('reabre un pago FAILED de un servicio por confirmar, sin tocar importes', async () => {
    m.queryRaw.mockResolvedValue([
      { status: 'FAILED', serviceId: 'svc-1', dueAt: inTenMinutes() },
    ]);
    m.serviceFindUnique.mockResolvedValue({ status: 'AWAITING_PAYMENT' });

    await expect(reopenFailedPayment('pay-1')).resolves.toBe(true);
    expect(m.update).toHaveBeenCalledWith({
      where: { id: 'pay-1' },
      data: { status: 'PENDING' },
    });
  });

  it('devuelve false si el pago ya no estaba FAILED', async () => {
    m.queryRaw.mockResolvedValue([{ status: 'PENDING', serviceId: 'svc-1' }]);

    await expect(reopenFailedPayment('pay-1')).resolves.toBe(false);
    expect(m.update).not.toHaveBeenCalled();
  });

  it.each(['CANCELLED', 'ACTIVE'])(
    'devuelve false si el servicio está %s',
    async (status) => {
      m.queryRaw.mockResolvedValue([
        { status: 'FAILED', serviceId: 'svc-1', dueAt: inTenMinutes() },
      ]);
      m.serviceFindUnique.mockResolvedValue({ status });

      await expect(reopenFailedPayment('pay-1')).resolves.toBe(false);
      expect(m.update).not.toHaveBeenCalled();
    },
  );
});
