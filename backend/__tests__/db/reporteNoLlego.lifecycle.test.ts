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
import { listRefundCasesResponseSchema } from '@destrabe/shared';
import { prisma, resetDb } from './helpers';
import { holdRow, race } from './race';
import { createApp } from '../../src/app';
import { env } from '../../src/lib/env';
import {
  configFlagStore,
  setFeatureFlagStore,
} from '../../src/lib/featureFlags';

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

const app = createApp();
const MINUTE = 60_000;
const ROUNDS = 5;
const ARRIVAL = 40;
const RESERVE = 20000;
const originalGateway = env.PAYMENT_GATEWAY;
const originalRate = env.PAYMENT_COMMISSION_RATE;

beforeEach(async () => {
  await resetDb();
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

async function awaitingService(
  confirmedAt = new Date(),
  estimatedMinutes: number | null = ARRIVAL,
) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(confirmedAt);
  await seedPeople();
  await prisma.service.create({
    data: {
      id: 'svc-1',
      clientProfileId: 'client-profile-1',
      type: 'BREAKDOWN',
      status: 'QUOTED',
      originLat: 4.65,
      originLng: -74.1,
      expiresAt: new Date(Date.now() + 60 * MINUTE),
    },
  });
  await prisma.quote.createMany({
    data: [
      {
        id: 'quote-a',
        serviceId: 'svc-1',
        operatorProfileId: 'op-profile-a',
        amount: 200000,
        estimatedMinutes,
      },
      {
        id: 'quote-b',
        serviceId: 'svc-1',
        operatorProfileId: 'op-profile-b',
        amount: 300000,
        estimatedMinutes: 5,
      },
    ],
  });
  const accepted = await request(app)
    .post('/quotes/quote-a/accept')
    .set(as('client-1'))
    .send({ expectedAmount: 200000 });
  expect(accepted.status).toBe(200);
  return prisma.payment.findUniqueOrThrow({ where: { serviceId: 'svc-1' } });
}

async function activeService(
  confirmedAt = new Date(),
  estimatedMinutes: number | null = ARRIVAL,
) {
  const payment = await awaitingService(confirmedAt, estimatedMinutes);
  const paid = await request(app)
    .post(`/payments/${payment.id}/simulate`)
    .set(as('client-1'))
    .send({ result: 'approved' });
  expect(paid.status).toBe(200);
  return payment;
}

async function lateService() {
  const t0 = new Date();
  const payment = await activeService(t0);
  at(t0.getTime() + 60 * MINUTE);
  return payment;
}

const at = (time: Date | number) => vi.setSystemTime(time);

const preview = (user: string, id = 'svc-1') =>
  request(app)
    .get(`/services/${id}/no-show`)
    .set(as(user))
    .then((res) => res);

const report = (user = 'client-1', id = 'svc-1') =>
  request(app)
    .post(`/services/${id}/no-show`)
    .set(as(user))
    .then((res) => res);

const cancel = (user: string) =>
  request(app)
    .post('/services/svc-1/cancel')
    .set(as(user))
    .send({ expectedRefund: 'FULL' })
    .then((res) => res);

const complete = () =>
  request(app)
    .patch('/services/svc-1/status')
    .set(as('op-a'))
    .send({ status: 'COMPLETED' })
    .then((res) => res);

const detail = (user: string) =>
  request(app)
    .get('/services/svc-1')
    .set(as(user))
    .then((res) => res);

const service = () =>
  prisma.service.findUniqueOrThrow({
    where: { id: 'svc-1' },
    include: { payment: { include: { attempts: true } } },
  });
const cases = () => prisma.refundCase.findMany();
const reports = () => prisma.noShowReport.findMany();

const NOT_REPORTABLE = {
  error: 'Only an active service can be reported',
  code: 'NOT_REPORTABLE',
};

async function expectNotReportable() {
  for (const res of [await preview('client-1'), await report()]) {
    expect(res.status).toBe(409);
    expect(res.body).toEqual(NOT_REPORTABLE);
  }
}

async function expectUntouched(status = 'ACTIVE') {
  expect((await service()).status).toBe(status);
  expect(await cases()).toEqual([]);
  expect(await reports()).toEqual([]);
}

describe('desde qué hora se puede reportar (#245)', () => {
  it.each([
    ['los minutos de la cotización aceptada más 15', ARRIVAL, 55],
    ['30 minutos más 15 si no hay estimado', null, 45],
    ['120 más 15 si el estimado guardado es mayor', 5000, 135],
  ])('la consulta suma %s', async (_name, estimated, minutes) => {
    const t0 = new Date();
    await activeService(t0, estimated);

    const res = await preview('client-1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      reportableFrom: new Date(t0.getTime() + minutes * MINUTE).toISOString(),
    });
  });

  it('un milisegundo antes responde 409 REPORT_TOO_EARLY y nada cambia', async () => {
    const t0 = new Date();
    await activeService(t0);
    const from = new Date(t0.getTime() + 55 * MINUTE);
    at(from.getTime() - 1);

    const res = await report();

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      code: 'REPORT_TOO_EARLY',
      reportableFrom: from.toISOString(),
    });
    await expectUntouched();
  });

  it('a la hora exacta cancela, guarda el reporte y abre el caso', async () => {
    const t0 = new Date();
    await activeService(t0);
    const reportedAt = new Date(t0.getTime() + 55 * MINUTE);
    at(reportedAt);

    const res = await report();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: 'svc-1',
      status: 'CANCELLED',
      cancelledBy: 'CLIENT',
      cancelledAt: reportedAt.toISOString(),
      refundCase: {
        amount: RESERVE,
        reason: 'OPERATOR_NO_SHOW',
        status: 'PENDING',
      },
      noShowReport: { createdAt: reportedAt.toISOString() },
    });
    const after = await service();
    expect(after).toMatchObject({
      status: 'CANCELLED',
      payment: { status: 'CONFIRMED' },
    });
    expect(await reports()).toEqual([
      {
        id: expect.any(String),
        serviceId: 'svc-1',
        clientProfileId: 'client-profile-1',
        operatorProfileId: 'op-profile-a',
        createdAt: reportedAt,
      },
    ]);
    expect(await cases()).toEqual([
      expect.objectContaining({
        paymentId: after.payment!.id,
        attemptId: after.payment!.attempts.find((a) => a.status === 'APPROVED')!
          .id,
        amount: RESERVE,
        reason: 'OPERATOR_NO_SHOW',
        status: 'PENDING',
        createdAt: reportedAt,
      }),
    ]);
  });
});

describe('quién puede reportar y en qué estado (#245)', () => {
  it.each(['client-2', 'op-a', 'op-b', 'admin-1'])(
    '%s recibe 404 y nada cambia',
    async (user) => {
      await lateService();

      expect((await preview(user)).status).toBe(404);
      const res = await report(user);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
      await expectUntouched();
    },
  );

  it('un servicio que no existe responde 404', async () => {
    await lateService();

    expect((await preview('client-1', 'nope')).status).toBe(404);
    expect((await report('client-1', 'nope')).status).toBe(404);
  });

  it('un servicio por confirmar responde 409 NOT_REPORTABLE (#279)', async () => {
    const t0 = new Date();
    await awaitingService(t0);
    at(t0.getTime() + 60 * MINUTE);

    await expectNotReportable();
    await expectUntouched('AWAITING_PAYMENT');
  });

  it('un servicio completado responde 409 NOT_REPORTABLE (#279)', async () => {
    await lateService();
    expect((await complete()).status).toBe(200);

    await expectNotReportable();
    await expectUntouched('COMPLETED');
  });

  it('un servicio cancelado responde 409 NOT_REPORTABLE y no suma otro caso (#279)', async () => {
    await lateService();
    expect((await cancel('op-a')).status).toBe(200);

    await expectNotReportable();
    expect(await cases()).toHaveLength(1);
    expect(await reports()).toEqual([]);
  });

  it('un servicio sin operador asignado responde 409', async () => {
    await lateService();
    await prisma.service.update({
      where: { id: 'svc-1' },
      data: { assignedOperatorProfileId: null },
    });

    expect((await report()).status).toBe(409);
    await expectUntouched();
  });

  it('reportar dos veces responde 409 y deja un solo reporte', async () => {
    await lateService();
    expect((await report()).status).toBe(200);

    expect((await report()).status).toBe(409);
    expect(await cases()).toHaveLength(1);
    expect(await reports()).toHaveLength(1);
  });
});

describe('el detalle dice si hubo reporte (#245)', () => {
  it('null antes; la fecha después, y el operador ve además el motivo', async () => {
    const payment = await lateService();
    expect((await detail('client-1')).body.noShowReport).toBeNull();
    expect((await detail('op-a')).body.noShowReport).toBeNull();

    const { body } = await report();

    const expected = { createdAt: body.noShowReport.createdAt };
    for (const user of ['client-1', 'admin-1']) {
      expect((await detail(user)).body.noShowReport).toEqual(expected);
    }
    const { confirmedAt } = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect((await detail('op-a')).body.noShowReport).toEqual({
      ...expected,
      arrivalMinutes: ARRIVAL,
      reportableFrom: new Date(
        confirmedAt!.getTime() + (ARRIVAL + 15) * MINUTE,
      ).toISOString(),
    });
    expect((await detail('op-b')).status).toBe(404);
  });
});

describe('el caso del reporte y la cuenta del cliente (#245)', () => {
  it('aparece en su lista y le impide eliminar la cuenta', async () => {
    await lateService();
    expect((await report()).status).toBe(200);

    const list = await request(app)
      .get('/api/me/refund-cases')
      .set(as('client-1'));
    expect(list.status).toBe(200);
    expect(listRefundCasesResponseSchema.parse(list.body).items).toEqual([
      expect.objectContaining({
        serviceId: 'svc-1',
        reason: 'OPERATOR_NO_SHOW',
        amount: RESERVE,
        status: 'PENDING',
      }),
    ]);

    const deleted = await request(app).delete('/api/me').set(as('client-1'));
    expect(deleted.status).toBe(409);
    expect(deleted.body.code).toBe('PENDING_REFUND');
  });
});

describe('concurrencia (#245)', () => {
  it('dos reportes simultáneos dejan un reporte y un caso', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      await resetDb();
      await lateService();

      const responses = await Promise.all([report(), report()]);

      expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await cases()).toHaveLength(1);
      expect(await reports()).toHaveLength(1);
      vi.useRealTimers();
    }
  });

  it('reportar mientras el operador cancela o completa: gana una sola acción', async () => {
    for (const other of [() => cancel('op-a'), complete]) {
      for (let round = 0; round < ROUNDS; round++) {
        await resetDb();
        await lateService();

        const [reported, rival] = await Promise.all([report(), other()]);

        expect([reported.status, rival.status].sort()).toEqual([200, 409]);
        const won = reported.status === 200;
        expect(await reports()).toHaveLength(won ? 1 : 0);
        const status = (await service()).status;
        expect(await cases()).toHaveLength(status === 'CANCELLED' ? 1 : 0);
        if (won) expect(status).toBe('CANCELLED');
        vi.useRealTimers();
      }
    }
  });

  it('si el operador asignado cambia mientras espera, responde 409 y nada cambia', async () => {
    const payment = await lateService();
    const release = await holdRow(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${payment.id} FOR UPDATE`;
      await tx.service.update({
        where: { id: 'svc-1' },
        data: { assignedOperatorProfileId: 'op-profile-b' },
      });
    });

    const [first, second] = await race(
      () => report(),
      () => report(),
      release,
    );

    expect([first.status, second.status]).toEqual([409, 409]);
    await expectUntouched();
  });
});
