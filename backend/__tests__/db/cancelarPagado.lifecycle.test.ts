import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import request from 'supertest';
import { prisma, resetDb } from './helpers';
import { holdRow } from './race';
import { createApp } from '../../src/app';
import { env } from '../../src/lib/env';
import {
  configFlagStore,
  setFeatureFlagStore,
} from '../../src/lib/featureFlags';
import { notifyClient } from '../../src/lib/notifications';

vi.mock('../../src/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(
        async ({ headers }: { headers: { authorization?: string } }) => {
          const id = headers.authorization?.replace('Bearer ', '');
          if (!id) return null;
          const role = id.startsWith('op-')
            ? 'OPERATOR'
            : id.startsWith('admin-')
              ? 'ADMIN'
              : 'CLIENT';
          return { user: { id, role } };
        },
      ),
    },
  },
  authHandler: vi.fn((_req, _res, next) => next()),
}));
vi.mock('../../src/lib/notifications', () => ({ notifyClient: vi.fn() }));

const app = createApp();
const MINUTE = 60_000;
const ROUNDS = 5;
const RESERVE = 20000;
const originalGateway = env.PAYMENT_GATEWAY;
const originalRate = env.PAYMENT_COMMISSION_RATE;

beforeEach(async () => {
  await resetDb();
  vi.mocked(notifyClient).mockClear();
  env.PAYMENT_GATEWAY = 'stub';
  env.PAYMENT_COMMISSION_RATE = 10;
  setFeatureFlagStore(configFlagStore({ pagoSimulado: { mode: 'all' } }));
});

afterEach(() => {
  vi.useRealTimers();
  env.PAYMENT_GATEWAY = originalGateway;
  env.PAYMENT_COMMISSION_RATE = originalRate;
  setFeatureFlagStore(configFlagStore({}));
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

const as = (id: string) => ({ Authorization: `Bearer ${id}` });

async function seedPeople() {
  await prisma.user.createMany({
    data: [
      { id: 'client-1', phoneNumber: '+573000000601' },
      { id: 'client-2', phoneNumber: '+573000000602' },
      { id: 'op-a', phoneNumber: '+573000000603', role: 'OPERATOR' },
      { id: 'op-b', phoneNumber: '+573000000604', role: 'OPERATOR' },
      { id: 'admin-1', phoneNumber: '+573000000605', role: 'ADMIN' },
    ],
  });
  await prisma.clientProfile.create({
    data: { id: 'client-profile-1', userId: 'client-1' },
  });
  for (const [id, userId, plate] of [
    ['op-profile-a', 'op-a', 'AAA111'],
    ['op-profile-b', 'op-b', 'BBB222'],
  ] as const) {
    await prisma.operatorProfile.create({
      data: {
        id,
        userId,
        truckType: 'grua',
        licensePlate: plate,
        available: true,
      },
    });
  }
}

let acceptedBody: Record<string, unknown> = {};

async function awaitingService() {
  await seedPeople();
  await prisma.service.create({
    data: {
      id: 'svc-1',
      photoUrl: 'https://example.com/foto-vieja.jpg',
      clientProfileId: 'client-profile-1',
      type: 'BREAKDOWN',
      status: 'QUOTED',
      originLat: 4.65,
      originLng: -74.1,
      expiresAt: new Date(Date.now() + 60 * MINUTE),
    },
  });
  await prisma.quote.create({
    data: {
      id: 'quote-a',
      serviceId: 'svc-1',
      operatorProfileId: 'op-profile-a',
      amount: 200000,
      estimatedMinutes: 30,
    },
  });
  const accepted = await request(app)
    .post('/quotes/quote-a/accept')
    .set(as('client-1'))
    .send({ expectedAmount: 200000 });
  expect(accepted.status).toBe(200);
  acceptedBody = accepted.body;
  return prisma.payment.findUniqueOrThrow({ where: { serviceId: 'svc-1' } });
}

async function paidService(confirmedAt = new Date()) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(confirmedAt);
  const payment = await awaitingService();
  const paid = await request(app)
    .post(`/payments/${payment.id}/simulate`)
    .set(as('client-1'))
    .send({ result: 'approved' });
  expect(paid.status).toBe(200);
  return payment;
}

const at = (time: Date | number) => vi.setSystemTime(time);

const preview = (user: string, id = 'svc-1') =>
  request(app)
    .get(`/services/${id}/cancellation`)
    .set(as(user))
    .then((res) => res);

const cancel = (user: string, expectedRefund: unknown, id = 'svc-1') =>
  request(app)
    .post(`/services/${id}/cancel`)
    .set(as(user))
    .send({ expectedRefund })
    .then((res) => res);

const complete = () =>
  request(app)
    .patch('/services/svc-1/status')
    .set(as('op-a'))
    .send({ status: 'COMPLETED' })
    .then((res) => res);

const service = () =>
  prisma.service.findUniqueOrThrow({
    where: { id: 'svc-1' },
    include: { payment: { include: { attempts: true } } },
  });

const cases = () => prisma.refundCase.findMany();

describe('confirmar el pago guarda la hora (#243)', () => {
  it('confirmedAt es la hora de la confirmación', async () => {
    const t0 = new Date();
    await paidService(t0);

    expect((await service()).payment?.confirmedAt).toEqual(t0);
  });
});

describe('cancela el operador: devolución completa (#243)', () => {
  it('la consulta dice FULL sin hora límite, aunque haya pasado una hora', async () => {
    const t0 = new Date();
    await paidService(t0);
    at(t0.getTime() + 60 * MINUTE);

    const res = await preview('op-a');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      refund: 'FULL',
      refundAmount: RESERVE,
      refundableUntil: null,
    });
  });

  it('cancela y crea un caso pendiente por la reserva cobrada', async () => {
    const t0 = new Date();
    await paidService(t0);
    const cancelledAt = new Date(t0.getTime() + 60 * MINUTE);
    at(cancelledAt);

    const res = await cancel('op-a', 'FULL');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: 'svc-1',
      status: 'CANCELLED',
      cancelledBy: 'OPERATOR',
      cancelledAt: cancelledAt.toISOString(),
      refundCase: {
        amount: RESERVE,
        currency: 'COP',
        reason: 'OPERATOR_CANCELLED',
        status: 'PENDING',
      },
    });
    const after = await service();
    const approved = after.payment!.attempts.find(
      (a) => a.status === 'APPROVED',
    );
    expect(after).toMatchObject({
      status: 'CANCELLED',
      cancelledBy: 'OPERATOR',
      cancelledAt,
      payment: { status: 'CONFIRMED' },
    });
    expect(approved).toBeDefined();
    expect(await cases()).toEqual([
      expect.objectContaining({
        id: res.body.refundCase.id,
        paymentId: after.payment!.id,
        attemptId: approved!.id,
        amount: RESERVE,
        reason: 'OPERATOR_CANCELLED',
        status: 'PENDING',
        note: null,
        closedAt: null,
        closedByUserId: null,
        createdAt: cancelledAt,
      }),
    ]);
    expect(notifyClient).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'svc-1' }),
      'operator_cancelled',
    );
  });

  it('al cancelar deja de recibir los datos del cliente (#250)', async () => {
    await paidService();
    await prisma.service.update({
      where: { id: 'svc-1' },
      data: { originLat: 4.654321, originAddress: 'Calle 9' },
    });
    const detail = () => request(app).get('/services/svc-1').set(as('op-a'));
    expect((await detail()).body).toMatchObject({
      originLat: 4.654321,
      originAddress: 'Calle 9',
    });

    const cancelled = await cancel('op-a', 'FULL');
    const after = await detail();

    for (const { body } of [cancelled, after]) {
      expect(body).toMatchObject({
        status: 'CANCELLED',
        cancelledBy: 'OPERATOR',
        originLat: 4.654,
      });
      for (const field of ['originAddress', 'photoUrl', 'clientProfileId']) {
        expect(body).not.toHaveProperty(field);
      }
    }
    expect(after.body.noShowReport).toBeNull();
  });

  it('el caso no guarda datos personales ni bancarios', async () => {
    await paidService();
    await cancel('op-a', 'FULL');

    const [refundCase] = await cases();
    expect(Object.keys(refundCase!).sort()).toEqual(
      [
        'id',
        'paymentId',
        'attemptId',
        'amount',
        'currency',
        'reason',
        'status',
        'note',
        'closedAt',
        'closedByUserId',
        'createdAt',
        'updatedAt',
      ].sort(),
    );
  });
});

describe('cancela el cliente: completa hasta 5 minutos después del pago (#243)', () => {
  it('a los 5 minutos exactos la consulta dice FULL hasta esa hora', async () => {
    const t0 = new Date();
    await paidService(t0);
    const limit = new Date(t0.getTime() + 5 * MINUTE);
    at(limit);

    const res = await preview('client-1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      refund: 'FULL',
      refundAmount: RESERVE,
      refundableUntil: limit.toISOString(),
    });
  });

  it('a los 5 minutos exactos cancela con devolución completa', async () => {
    const t0 = new Date();
    await paidService(t0);
    at(t0.getTime() + 5 * MINUTE);

    const res = await cancel('client-1', 'FULL');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'CANCELLED',
      cancelledBy: 'CLIENT',
      refundCase: { amount: RESERVE, reason: 'CLIENT_CANCELLED' },
    });
    expect(await cases()).toHaveLength(1);
    expect(notifyClient).not.toHaveBeenCalledWith(
      expect.anything(),
      'operator_cancelled',
    );
  });

  it('un milisegundo después la consulta dice NONE', async () => {
    const t0 = new Date();
    await paidService(t0);
    at(t0.getTime() + 5 * MINUTE + 1);

    const res = await preview('client-1');

    expect(res.body).toEqual({
      refund: 'NONE',
      refundAmount: 0,
      refundableUntil: new Date(t0.getTime() + 5 * MINUTE).toISOString(),
    });
  });

  it('un milisegundo después, esperar FULL responde 409 REFUND_CHANGED y no cancela', async () => {
    const t0 = new Date();
    await paidService(t0);
    at(t0.getTime() + 5 * MINUTE + 1);

    const res = await cancel('client-1', 'FULL');

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      code: 'REFUND_CHANGED',
      refund: 'NONE',
      refundAmount: 0,
      refundableUntil: new Date(t0.getTime() + 5 * MINUTE).toISOString(),
    });
    expect((await service()).status).toBe('ACTIVE');
    expect(await cases()).toEqual([]);
  });

  it('después de la ventana, con NONE cancela sin caso', async () => {
    const t0 = new Date();
    await paidService(t0);
    at(t0.getTime() + 20 * MINUTE);

    const res = await cancel('client-1', 'NONE');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'CANCELLED',
      cancelledBy: 'CLIENT',
      refundCase: null,
    });
    expect(await cases()).toEqual([]);
    expect((await service()).payment?.status).toBe('CONFIRMED');
  });

  it('dentro de la ventana, esperar NONE responde 409 REFUND_CHANGED', async () => {
    const t0 = new Date();
    await paidService(t0);
    at(t0.getTime() + MINUTE);

    const res = await cancel('client-1', 'NONE');

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: 'REFUND_CHANGED', refund: 'FULL' });
    expect((await service()).status).toBe('ACTIVE');
  });
});

describe('pagos confirmados antes de esta versión (#243)', () => {
  async function legacyPaid() {
    await seedPeople();
    await prisma.service.create({
      data: {
        id: 'svc-1',
        clientProfileId: 'client-profile-1',
        type: 'BREAKDOWN',
        status: 'ACTIVE',
        originLat: 4.65,
        originLng: -74.1,
        expiresAt: new Date(Date.now() + 60 * MINUTE),
        assignedOperatorProfileId: 'op-profile-a',
      },
    });
    return prisma.payment.create({
      data: {
        serviceId: 'svc-1',
        amount: 200000,
        commission: RESERVE,
        operatorAmount: 180000,
        status: 'CONFIRMED',
      },
    });
  }

  it('sin confirmedAt, la ventana cuenta desde updatedAt', async () => {
    const payment = await legacyPaid();

    const res = await preview('client-1');

    expect(res.body).toEqual({
      refund: 'FULL',
      refundAmount: RESERVE,
      refundableUntil: new Date(
        payment.updatedAt.getTime() + 5 * MINUTE,
      ).toISOString(),
    });
  });

  it('sin intento, el caso lleva la reserva del pago', async () => {
    const payment = await legacyPaid();

    const res = await cancel('op-a', 'FULL');

    expect(res.status).toBe(200);
    expect(await cases()).toEqual([
      expect.objectContaining({
        paymentId: payment.id,
        attemptId: null,
        amount: RESERVE,
      }),
    ]);
  });
});

describe('quién puede cancelar (#243)', () => {
  it.each(['client-2', 'op-b', 'admin-1'])(
    '%s recibe 404 y nada cambia',
    async (user) => {
      await paidService();

      expect((await preview(user)).status).toBe(404);
      expect((await cancel(user, 'FULL')).status).toBe(404);
      expect((await service()).status).toBe('ACTIVE');
      expect(await cases()).toEqual([]);
    },
  );

  it('un servicio que no existe responde 404', async () => {
    await paidService();

    expect((await preview('client-1', 'nope')).status).toBe(404);
    expect((await cancel('client-1', 'FULL', 'nope')).status).toBe(404);
  });

  it('un servicio por confirmar responde 409 INVALID_TRANSITION', async () => {
    await awaitingService();

    for (const res of [
      await preview('client-1'),
      await cancel('client-1', 'FULL'),
    ]) {
      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: 'Only an active service can be cancelled this way',
        code: 'INVALID_TRANSITION',
      });
    }
    expect((await service()).status).toBe('AWAITING_PAYMENT');
  });

  it('un servicio completado no se cancela', async () => {
    await paidService();
    expect((await complete()).status).toBe(200);

    expect((await preview('client-1')).status).toBe(409);
    expect((await cancel('op-a', 'FULL')).status).toBe(409);
    expect((await service()).status).toBe('COMPLETED');
    expect(await cases()).toEqual([]);
  });

  it('cancelar dos veces responde 409 y deja un solo caso', async () => {
    await paidService();
    expect((await cancel('op-a', 'FULL')).status).toBe(200);

    expect((await cancel('op-a', 'FULL')).status).toBe(409);
    expect((await cancel('client-1', 'FULL')).status).toBe(409);
    expect(await cases()).toHaveLength(1);
  });

  it.each([{}, { expectedRefund: 'PARTIAL' }])(
    'un cuerpo inválido %j responde 400',
    async (body) => {
      await paidService();

      const res = await request(app)
        .post('/services/svc-1/cancel')
        .set(as('client-1'))
        .send(body);

      expect(res.status).toBe(400);
      expect((await service()).status).toBe('ACTIVE');
    },
  );

  it('PATCH /status no cancela un servicio pagado', async () => {
    await paidService();

    const res = await request(app)
      .patch('/services/svc-1/status')
      .set(as('client-1'))
      .send({ status: 'CANCELLED' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CANCEL_CONFIRMATION_REQUIRED');
    expect((await service()).status).toBe('ACTIVE');
  });
});

describe('el servicio cancelado no vuelve a recibir cotizaciones (#243)', () => {
  it('cotizar responde 409', async () => {
    await paidService();
    await cancel('op-a', 'FULL');

    const res = await request(app)
      .post('/services/svc-1/quotes')
      .set(as('op-b'))
      .send({ amount: 150000, estimatedMinutes: 20 });

    expect(res.status).toBe(409);
    expect(
      await prisma.quote.count({
        where: { operatorProfileId: 'op-profile-b' },
      }),
    ).toBe(0);
  });
});

describe('concurrencia (#243)', () => {
  it.each(['op-a', 'client-1'])(
    'si el operador asignado cambia mientras %s espera, responde 409 y nada cambia (#245)',
    async (user) => {
      const payment = await paidService();
      const release = await holdRow(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${payment.id} FOR UPDATE`;
        await tx.service.update({
          where: { id: 'svc-1' },
          data: { assignedOperatorProfileId: 'op-profile-b' },
        });
      });
      const pending = cancel(user, 'FULL');
      try {
        await vi.waitFor(async () => {
          const [row] = await prisma.$queryRaw<{ count: number }[]>`
            SELECT count(*)::int AS count FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`;
          expect(row!.count).toBe(1);
        });
      } finally {
        await release();
      }

      expect((await pending).status).toBe(409);
      expect(await service()).toMatchObject({
        status: 'ACTIVE',
        assignedOperatorProfileId: 'op-profile-b',
      });
      expect(await cases()).toEqual([]);
    },
  );

  it('dos cancelaciones simultáneas crean un solo caso', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      await resetDb();
      await paidService();

      const responses = await Promise.all([
        cancel('client-1', 'FULL'),
        cancel('op-a', 'FULL'),
      ]);

      expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await cases()).toHaveLength(1);
      expect((await service()).status).toBe('CANCELLED');
      vi.useRealTimers();
    }
  });

  it('cancelar mientras el operador completa: gana una sola acción', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      await resetDb();
      await paidService();

      const [cancelled, completed] = await Promise.all([
        cancel('client-1', 'FULL'),
        complete(),
      ]);

      expect([cancelled.status, completed.status].sort()).toEqual([200, 409]);
      const after = await service();
      const refundCases = await cases();
      if (after.status === 'CANCELLED') {
        expect(cancelled.status).toBe(200);
        expect(refundCases).toHaveLength(1);
      } else {
        expect(after.status).toBe('COMPLETED');
        expect(completed.status).toBe(200);
        expect(refundCases).toEqual([]);
      }
      vi.useRealTimers();
    }
  });
});

describe('las respuestas ya no devuelven el enlace de foto (#295)', () => {
  it('aceptar una cotización no devuelve photoUrl', async () => {
    await awaitingService();
    expect(acceptedBody).toMatchObject({ id: 'svc-1' });
    expect(acceptedBody).not.toHaveProperty('photoUrl');
  });

  it('cancelar un servicio pagado no devuelve photoUrl al cliente', async () => {
    await paidService();
    const res = await cancel('client-1', 'FULL');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');
    expect(res.body).not.toHaveProperty('photoUrl');
  });
});
