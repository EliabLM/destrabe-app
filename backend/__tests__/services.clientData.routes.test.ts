import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { configFlagStore, setFeatureFlagStore } from '../src/lib/featureFlags';

const m = vi.hoisted(() => ({
  session: vi.fn(),
  serviceFindUnique: vi.fn(),
  serviceFindMany: vi.fn(),
  quoteFindMany: vi.fn(),
  operatorFindUnique: vi.fn(),
  attemptFindMany: vi.fn(),
  reportFindUnique: vi.fn(),
  refundCaseFindMany: vi.fn(),
}));

vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession: m.session } },
  authHandler: vi.fn((_req, _res, next) => next()),
}));
vi.mock('../src/lib/prisma', () => ({
  prisma: {
    service: { findUnique: m.serviceFindUnique, findMany: m.serviceFindMany },
    operatorProfile: { findUnique: m.operatorFindUnique },
    quote: { findMany: m.quoteFindMany },
    paymentAttempt: { findMany: m.attemptFindMany },
    noShowReport: { findUnique: m.reportFindUnique },
    refundCase: { findMany: m.refundCaseFindMany },
  },
}));

const HIDDEN_FROM_OPERATOR = [
  'client',
  'clientProfileId',
  'photoUrl',
  'originAddress',
  'destAddress',
  'acceptedQuoteId',
  'assignedOperatorProfileId',
];

function payment(status: string) {
  return {
    id: 'pay-1',
    status,
    amount: 200000,
    commission: 20000,
    operatorAmount: 180000,
  };
}

function svc(status: string, paymentStatus: string | null) {
  return {
    id: 'svc-1',
    clientProfileId: 'cp-1',
    client: { id: 'cp-1', userId: 'client-user' },
    type: 'BREAKDOWN',
    status,
    description: 'Llanta pinchada',
    originLat: 10.391049,
    originLng: -75.479426,
    originAddress: 'Calle 1 # 2-3',
    destLat: 10.423456,
    destLng: -75.548765,
    destAddress: 'Calle 2 # 3-4',
    acceptedQuoteId: 'q-1',
    assignedOperatorProfileId: 'op-a',
    expiresAt: new Date(Date.now() + 600_000),
    createdAt: new Date('2026-12-25T10:00:00Z'),
    updatedAt: new Date('2026-12-25T10:00:00Z'),
    payment: paymentStatus ? payment(paymentStatus) : null,
    assignedOperator: {
      id: 'op-a',
      photoKey: null,
      truckType: 'Plataforma',
      licensePlate: 'ABC123',
      user: { name: 'Luis Mora', phoneNumber: '+573001230000' },
    },
  };
}

const as = (id: string, role: string) =>
  m.session.mockResolvedValue({ user: { id, role } });

beforeEach(() => {
  vi.resetAllMocks();
  m.operatorFindUnique.mockResolvedValue({
    id: 'op-a',
    vehicleTypes: ['CAR'],
    quotes: [],
  });
  m.attemptFindMany.mockResolvedValue([]);
  m.refundCaseFindMany.mockResolvedValue([]);
});

describe('GET /services/:id del operador asignado (#232)', () => {
  it.each([
    ['AWAITING_PAYMENT', 'PENDING'],
    ['AWAITING_PAYMENT', 'FAILED'],
    ['AWAITING_PAYMENT', null],
    ['CANCELLED', 'FAILED'],
  ])(
    'con el servicio %s y el pago %s ve la vista aproximada y los importes',
    async (status, paymentStatus) => {
      m.serviceFindUnique.mockResolvedValue(svc(status, paymentStatus));
      as('op-user-a', 'OPERATOR');

      const res = await request(createApp()).get('/services/svc-1');

      expect(res.status).toBe(200);
      expect(res.body.originLat).toBe(10.391);
      expect(res.body.originLng).toBe(-75.479);
      expect(res.body.destLat).toBe(10.423);
      expect(res.body.destLng).toBe(-75.549);
      expect(res.body.payment).toEqual(
        paymentStatus ? payment(paymentStatus) : null,
      );
      for (const field of HIDDEN_FROM_OPERATOR) {
        expect(res.body).not.toHaveProperty(field);
      }
      expect(JSON.stringify(res.body)).not.toMatch(
        /Calle|foto\.jpg|Luis|3001230000|ABC123/,
      );
    },
  );

  it.each([['ACTIVE'], ['COMPLETED']])(
    'con el pago confirmado y el servicio %s ve el detalle completo',
    async (status) => {
      m.serviceFindUnique.mockResolvedValue(svc(status, 'CONFIRMED'));
      as('op-user-a', 'OPERATOR');

      const res = await request(createApp()).get('/services/svc-1');

      expect(res.status).toBe(200);
      expect(res.body.originLat).toBe(10.391049);
      expect(res.body.originAddress).toBe('Calle 1 # 2-3');
      expect(res.body.destAddress).toBe('Calle 2 # 3-4');
      expect(res.body).not.toHaveProperty('photoUrl');
      expect(res.body.payment.status).toBe('CONFIRMED');
      expect(res.body).not.toHaveProperty('client');
      expect(res.body).not.toHaveProperty('clientProfileId');
    },
  );
});

describe('GET /services/:id del operador de un servicio cancelado (#250)', () => {
  const cancelledAt = new Date('2026-12-25T11:00:00Z');
  const detail = async (paymentStatus: string, cancelledBy: string | null) => {
    m.serviceFindUnique.mockResolvedValue({
      ...svc('CANCELLED', paymentStatus),
      cancelledAt,
      cancelledBy,
    });
    as('op-user-a', 'OPERATOR');
    return request(createApp()).get('/services/svc-1');
  };

  it.each([
    ['CONFIRMED', 'OPERATOR'],
    ['CONFIRMED', 'CLIENT'],
    ['REFUNDED', 'CLIENT'],
    ['FAILED', null],
  ])(
    'con el pago %s y cancelado por %s no ve los datos del cliente',
    async (paymentStatus, cancelledBy) => {
      const res = await detail(paymentStatus, cancelledBy);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        status: 'CANCELLED',
        originLat: 10.391,
        originLng: -75.479,
        destLat: 10.423,
        destLng: -75.549,
        cancelledAt: cancelledAt.toISOString(),
        cancelledBy,
        noShowReport: null,
        payment: payment(paymentStatus),
      });
      for (const field of HIDDEN_FROM_OPERATOR) {
        expect(res.body).not.toHaveProperty(field);
      }
      expect(JSON.stringify(res.body)).not.toMatch(
        /Calle|foto\.jpg|10\.391049|75\.479426/,
      );
    },
  );

  it.each([
    ['los minutos que indicó', 25, 25, '2026-12-25T10:40:00.000Z'],
    ['null si no indicó, y cuenta 30', null, null, '2026-12-25T10:45:00.000Z'],
    ['120 si indicó más', 5000, 120, '2026-12-25T12:15:00.000Z'],
  ])(
    'si lo reportaron, el motivo trae %s',
    async (_case, estimatedMinutes, arrivalMinutes, reportableFrom) => {
      const createdAt = new Date('2026-12-25T12:30:00Z');
      m.reportFindUnique.mockResolvedValue({
        createdAt,
        service: {
          acceptedQuote: { estimatedMinutes },
          payment: {
            confirmedAt: new Date('2026-12-25T10:00:00Z'),
            updatedAt: new Date('2026-12-25T12:30:00Z'),
          },
        },
      });

      const res = await detail('CONFIRMED', 'CLIENT');

      expect(res.body.noShowReport).toEqual({
        createdAt: createdAt.toISOString(),
        arrivalMinutes,
        reportableFrom,
      });
    },
  );
});

describe('GET /services/:id del cliente (#232)', () => {
  it('sin operador asignado trae operator null', async () => {
    m.serviceFindUnique.mockResolvedValue({
      ...svc('QUOTED', null),
      assignedOperatorProfileId: null,
      assignedOperator: null,
    });
    as('client-user', 'CLIENT');

    const res = await request(createApp()).get('/services/svc-1');

    expect(res.status).toBe(200);
    expect(res.body.operator).toBeNull();
    expect(res.body).not.toHaveProperty('assignedOperator');
  });

  it('antes del pago ve solo el tipo de grúa, sin nombre, teléfono ni placa', async () => {
    m.serviceFindUnique.mockResolvedValue(svc('AWAITING_PAYMENT', 'PENDING'));
    as('client-user', 'CLIENT');

    const res = await request(createApp()).get('/services/svc-1');

    expect(res.status).toBe(200);
    expect(res.body.operator).toEqual({
      id: 'op-a',
      truckType: 'Plataforma',
      hasPhoto: false,
      photoVersion: null,
    });
    expect(res.body).not.toHaveProperty('assignedOperator');
    expect(JSON.stringify(res.body)).not.toMatch(/Luis|3001230000|ABC123/);
  });

  it('con el pago confirmado ve también el teléfono y la placa', async () => {
    m.serviceFindUnique.mockResolvedValue(svc('ACTIVE', 'CONFIRMED'));
    as('client-user', 'CLIENT');

    const res = await request(createApp()).get('/services/svc-1');

    expect(res.status).toBe(200);
    expect(res.body.operator).toEqual({
      id: 'op-a',
      hasPhoto: false,
      photoVersion: null,
      name: 'Luis Mora',
      truckType: 'Plataforma',
      phoneNumber: '+573001230000',
      licensePlate: 'ABC123',
    });
    expect(res.body).not.toHaveProperty('assignedOperator');
  });
});

describe('GET /services/:id: cobro por devolver (#238)', () => {
  const dueAt = new Date('2026-12-25T10:10:00Z');
  const charge = (receivedAmount: number, updatedAt: string) => ({
    receivedAmount,
    updatedAt: new Date(updatedAt),
  });
  const LATE = '2026-12-25T10:11:00Z';
  const ON_TIME = '2026-12-25T10:05:00Z';

  const detail = async (attempts: object[]) => {
    const service = svc('QUOTED', 'FAILED');
    m.serviceFindUnique.mockResolvedValue({
      ...service,
      payment: { ...service.payment, dueAt },
    });
    m.attemptFindMany.mockResolvedValue(attempts);
    return request(createApp()).get('/services/svc-1');
  };

  it.each([
    ['sin cobros por devolver', [], null],
    [
      'uno después de la hora límite',
      [charge(9500, LATE)],
      { amount: 9500, late: true },
    ],
    [
      'uno antes de la hora límite',
      [charge(9500, ON_TIME)],
      { amount: 9500, late: false },
    ],
    [
      'varios',
      [charge(9500, LATE), charge(500, ON_TIME)],
      { amount: 10000, late: false },
    ],
  ])('%s', async (_case, attempts, refund) => {
    as('client-user', 'CLIENT');

    const res = await detail(attempts);

    expect(res.status).toBe(200);
    expect(res.body.refund).toEqual(refund);
    expect(m.attemptFindMany.mock.calls[0]![0].where).toEqual({
      payment: { serviceId: 'svc-1' },
      status: 'REFUND_PENDING',
      receivedCurrency: 'COP',
      NOT: { refundCase: { is: { status: 'DONE' } } },
    });
  });

  it('el operador no lo recibe', async () => {
    as('op-user-a', 'OPERATOR');

    const res = await detail([charge(9500, LATE)]);

    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('refund');
    expect(m.attemptFindMany).not.toHaveBeenCalled();
  });
});

describe('GET /services/:id: casos de devolución (#249)', () => {
  const refundCase = {
    id: 'case-1',
    amount: 9500,
    currency: 'COP',
    reason: 'OPERATOR_CANCELLED',
    status: 'PENDING',
    createdAt: new Date('2026-12-25T20:42:00Z'),
    closedAt: null,
    payment: {
      serviceId: 'svc-1',
      service: {
        type: 'BREAKDOWN',
        createdAt: new Date('2026-12-25T20:00:00Z'),
      },
    },
  };

  beforeEach(() => {
    m.serviceFindUnique.mockResolvedValue(svc('CANCELLED', 'CONFIRMED'));
    m.refundCaseFindMany.mockResolvedValue([refundCase]);
  });

  it.each([
    ['el cliente', 'client-user', 'CLIENT'],
    ['el administrador', 'admin-1', 'ADMIN'],
  ])('%s los recibe con la fecha máxima', async (_who, id, role) => {
    as(id, role);

    const res = await request(createApp()).get('/services/svc-1');

    expect(res.body.refundCases).toEqual([
      {
        id: 'case-1',
        serviceId: 'svc-1',
        amount: 9500,
        currency: 'COP',
        reason: 'OPERATOR_CANCELLED',
        status: 'PENDING',
        createdAt: '2026-12-25T20:42:00.000Z',
        closedAt: null,
        dueDate: '2026-12-30',
      },
    ]);
  });

  it('el operador no los recibe', async () => {
    as('op-user-a', 'OPERATOR');

    const res = await request(createApp()).get('/services/svc-1');

    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('refundCases');
    expect(m.refundCaseFindMany).not.toHaveBeenCalled();
  });
});

describe('GET /services/:id/quotes del cliente (#232)', () => {
  it('no pide la placa de los operadores que cotizaron', async () => {
    m.serviceFindUnique.mockResolvedValue(svc('QUOTED', null));
    m.quoteFindMany.mockResolvedValue([]);
    as('client-user', 'CLIENT');

    const res = await request(createApp()).get('/services/svc-1/quotes');

    expect(res.status).toBe(200);
    expect(m.quoteFindMany.mock.calls[0][0].include.operator.select).toEqual({
      truckType: true,
      rating: true,
      photoKey: true,
    });
  });
});

describe('GET /api/operator/services (#232)', () => {
  const row = (paymentStatus: string | null, status = 'AWAITING_PAYMENT') => ({
    id: 'svc-1',
    type: 'BREAKDOWN',
    status,
    originLat: 10.391049,
    originLng: -75.479426,
    originAddress: 'Calle 1 # 2-3',
    destLat: 10.423456,
    destLng: -75.548765,
    destAddress: 'Calle 2 # 3-4',
    description: 'Llanta pinchada',
    createdAt: new Date('2026-12-25T10:00:00Z'),
    client: { user: { name: 'Ana Ruiz', phoneNumber: '+573009998877' } },
    payment: paymentStatus ? { status: paymentStatus, amount: 20000 } : null,
  });

  beforeEach(() => {
    setFeatureFlagStore(
      configFlagStore({ serviciosOperador: { mode: 'all' } }),
    );
  });

  it.each([
    ['PENDING', 'AWAITING_PAYMENT'],
    ['FAILED', 'AWAITING_PAYMENT'],
    [null, 'AWAITING_PAYMENT'],
    ['CONFIRMED', 'CANCELLED'],
    ['REFUNDED', 'CANCELLED'],
  ])(
    'con el pago %s y el servicio %s oculta los datos del cliente',
    async (paymentStatus, status) => {
      m.serviceFindMany.mockResolvedValue([row(paymentStatus, status)]);
      as('op-user-a', 'OPERATOR');

      const res = await request(createApp()).get('/api/operator/services');

      expect(res.status).toBe(200);
      const [item] = res.body.items;
      expect(item.client).toEqual({ name: null, phoneNumber: null });
      expect(item.originAddress).toBeNull();
      expect(item.destAddress).toBeNull();
      expect(item.originLat).toBe(10.391);
      expect(item.originLng).toBe(-75.479);
      expect(item.destLat).toBe(10.423);
      expect(item.destLng).toBe(-75.549);
      expect(JSON.stringify(res.body)).not.toMatch(
        /Ana|9998877|Calle|10\.391049|75\.479426/,
      );
    },
  );

  it('con el pago confirmado entrega los datos reales', async () => {
    m.serviceFindMany.mockResolvedValue([
      { ...row('CONFIRMED'), status: 'ACTIVE' },
    ]);
    as('op-user-a', 'OPERATOR');

    const res = await request(createApp()).get('/api/operator/services');

    const [item] = res.body.items;
    expect(item.client).toEqual({
      name: 'Ana Ruiz',
      phoneNumber: '+573009998877',
    });
    expect(item.originAddress).toBe('Calle 1 # 2-3');
    expect(item.originLat).toBe(10.391049);
    expect(item.destAddress).toBe('Calle 2 # 3-4');
  });
});
