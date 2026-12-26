import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  reopenFailedPayment,
  settleNotice,
  settleSimulatedPayment,
} from '../src/services/paymentSettlement';

const m = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
  serviceUpdateMany: vi.fn(),
  serviceFindUnique: vi.fn(),
  attemptFindUnique: vi.fn(),
  attemptFindFirst: vi.fn(),
  attemptUpdate: vi.fn(),
  attemptUpsert: vi.fn(),
  caseCreate: vi.fn(),
  queryRaw: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
}));

vi.mock('../src/lib/logger', () => ({
  logger: { child: () => ({ warn: m.warn, info: m.info }) },
}));
vi.mock('../src/lib/prisma', () => {
  const tx = {
    payment: { findUnique: m.findUnique, update: m.update },
    service: {
      updateMany: m.serviceUpdateMany,
      findUnique: m.serviceFindUnique,
    },
    paymentAttempt: {
      findUnique: m.attemptFindUnique,
      findUniqueOrThrow: m.attemptFindUnique,
      findFirst: m.attemptFindFirst,
      update: m.attemptUpdate,
      upsert: m.attemptUpsert,
    },
    refundCase: { create: m.caseCreate },
    $queryRaw: m.queryRaw,
  };
  return {
    prisma: {
      ...tx,
      $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});

const ATTEMPT = {
  id: 'att-1',
  paymentId: 'pay-1',
  reference: 'reserva-1',
  amount: 20000,
  currency: 'COP',
  status: 'PENDING',
  transactionId: null,
};
const NOTICE = {
  reference: 'reserva-1',
  transactionId: 'tx-1',
  amount: 20000,
  currency: 'COP',
  status: 'CONFIRMED' as const,
};

const isAccountLock = (sql: TemplateStringsArray) =>
  sql.join('').includes('"User"');

function given({
  deletedAt = null as Date | null,
  serviceStatus = 'AWAITING_PAYMENT',
  operator = 'op-1' as string | null,
} = {}) {
  m.findUnique.mockResolvedValue({
    serviceId: 'svc-1',
    service: {
      assignedOperatorProfileId: operator,
      client: { userId: 'client-user' },
    },
  });
  m.serviceFindUnique.mockResolvedValue({
    status: serviceStatus,
    assignedOperatorProfileId: operator,
  });
  m.queryRaw.mockImplementation(async (sql: TemplateStringsArray) =>
    isAccountLock(sql)
      ? [{ deletedAt }]
      : [
          {
            id: 'pay-1',
            serviceId: 'svc-1',
            status: 'PENDING',
            commission: 20000,
            dueAt: inTenMinutes(),
          },
        ],
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  given();
  m.attemptFindUnique.mockResolvedValue(ATTEMPT);
  m.serviceUpdateMany.mockResolvedValue({ count: 1 });
  m.attemptUpdate.mockImplementation(async ({ data }) => ({
    ...ATTEMPT,
    ...data,
  }));
  m.caseCreate.mockImplementation(async ({ data }) => ({
    id: 'case-1',
    ...data,
  }));
});

describe('settleNotice (#234)', () => {
  it('bloquea las cuentas, el pago y el servicio, en ese orden', async () => {
    const order: string[] = [];
    const respond = m.queryRaw.getMockImplementation()!;
    m.queryRaw.mockImplementation(async (sql: TemplateStringsArray) => {
      order.push(isAccountLock(sql) ? 'cuentas' : 'pago');
      return respond(sql);
    });
    m.serviceUpdateMany.mockImplementation(async () => {
      order.push('servicio');
      return { count: 1 };
    });

    await expect(settleNotice(NOTICE)).resolves.toBe('APPROVED');

    expect(order).toEqual(['cuentas', 'pago', 'servicio']);
    expect(m.serviceUpdateMany).toHaveBeenCalledWith({
      where: { id: 'svc-1', status: 'AWAITING_PAYMENT' },
      data: { status: 'ACTIVE' },
    });
    expect(m.warn).not.toHaveBeenCalled();
  });

  it.each([
    ['la cuenta se eliminó', { deletedAt: new Date() }],
    ['el servicio no tiene operador', { operator: null }],
    ['el servicio está cancelado', { serviceStatus: 'CANCELLED' }],
  ])('si %s, el cobro queda por devolver', async (_name, state) => {
    given(state);

    await expect(settleNotice(NOTICE)).resolves.toBe('REFUND_PENDING');

    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();
    expect(m.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'payment_refund_pending',
        reason: 'SERVICE_CHANGED',
      }),
      expect.any(String),
    );
  });

  it('sin operador asignado también bloquea la cuenta del cliente antes del pago (#246)', async () => {
    given({ operator: null, serviceStatus: 'QUOTED' });

    await settleNotice(NOTICE);

    expect(
      m.queryRaw.mock.calls.map(([sql]) =>
        isAccountLock(sql) ? 'cuenta' : 'pago',
      ),
    ).toEqual(['cuenta', 'pago']);
    expect(m.queryRaw.mock.calls[0]![1]).toBe('client-user');
  });

  it('un cobro por devolver abre su caso (#246)', async () => {
    given({ serviceStatus: 'CANCELLED' });

    await settleNotice(NOTICE);

    expect(m.caseCreate).toHaveBeenCalledWith({
      data: {
        paymentId: 'pay-1',
        attemptId: 'att-1',
        amount: 20000,
        currency: 'COP',
        reason: 'SERVICE_CHANGED',
      },
    });
  });

  it('un cobro que confirma no abre caso (#246)', async () => {
    await settleNotice(NOTICE);

    expect(m.caseCreate).not.toHaveBeenCalled();
  });

  it('un error de la base al bloquear las cuentas no se toma por cuenta eliminada', async () => {
    m.queryRaw.mockRejectedValue(new Error('db caída'));

    await expect(settleNotice(NOTICE)).rejects.toThrow('db caída');
    expect(m.attemptUpdate).not.toHaveBeenCalled();
  });

  it.each(['APPROVED', 'REFUND_PENDING'])(
    'un rechazo de la transacción ya %s no cambia nada y queda en el log (#236)',
    async (status) => {
      m.attemptFindUnique.mockResolvedValue({
        ...ATTEMPT,
        status,
        transactionId: 'tx-1',
      });

      await expect(settleNotice({ ...NOTICE, status: 'FAILED' })).resolves.toBe(
        status,
      );

      expect(m.attemptUpdate).not.toHaveBeenCalled();
      expect(m.warn).toHaveBeenCalledWith(
        {
          event: 'payment_voided_after_approval',
          serviceId: 'svc-1',
          paymentId: 'pay-1',
          attemptId: 'att-1',
          attemptStatus: status,
          transactionId: 'tx-1',
        },
        expect.any(String),
      );
    },
  );

  it('el rechazo de otra transacción sobre un intento cobrado no se registra', async () => {
    m.attemptFindUnique.mockResolvedValue({
      ...ATTEMPT,
      status: 'APPROVED',
      transactionId: 'tx-otra',
    });

    await settleNotice({ ...NOTICE, status: 'FAILED' });

    expect(m.warn).not.toHaveBeenCalled();
  });

  it('devuelve null si la referencia no existe y lo registra', async () => {
    m.attemptFindUnique.mockResolvedValue(null);

    await expect(settleNotice(NOTICE)).resolves.toBeNull();
    expect(m.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'payment_unknown_reference',
        amount: 20000,
        currency: 'COP',
      }),
      expect.any(String),
    );
  });
});

describe('settleSimulatedPayment (#234)', () => {
  it('no paga un servicio sin operador', async () => {
    given({ operator: null });

    await expect(
      settleSimulatedPayment('pay-1', 'CONFIRMED'),
    ).rejects.toMatchObject({ status: 409, code: 'INVALID_TRANSITION' });
    expect(m.attemptUpdate).not.toHaveBeenCalled();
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
