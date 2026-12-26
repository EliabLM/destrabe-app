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
import { refundDueDate } from '@destrabe/shared';
import { prisma, resetDb } from './helpers';
import { holdRow, race } from './race';
import { createApp } from '../../src/app';
import {
  releaseOverdueServices,
  sweepServices,
} from '../../src/jobs/serviceExpiry.job';
import { env } from '../../src/lib/env';
import { openMissingRefundCases } from '../../src/services/refundCases';
import {
  configFlagStore,
  setFeatureFlagStore,
} from '../../src/lib/featureFlags';

const capture = vi.hoisted(() => ({ lines: [] as string[] }));

vi.mock('../../src/lib/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/logger')>();
  return {
    ...actual,
    logger: actual.createLogger({
      destination: { write: (line: string) => void capture.lines.push(line) },
    }),
  };
});
vi.mock('../../src/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(
        async ({ headers }: { headers: { authorization?: string } }) => {
          const id = headers.authorization?.replace('Bearer ', '');
          if (!id) return null;
          return {
            user: { id, role: id.startsWith('op-') ? 'OPERATOR' : 'CLIENT' },
          };
        },
      ),
    },
  },
  authHandler: vi.fn((_req, _res, next) => next()),
}));

const app = createApp();
const originalGateway = env.PAYMENT_GATEWAY;
const originalRate = env.PAYMENT_COMMISSION_RATE;
const CLIENT_PHONE = '+573000000601';

beforeEach(async () => {
  await resetDb();
  capture.lines.length = 0;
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

const accept = (quoteId: string, expectedAmount: number) =>
  request(app)
    .post(`/quotes/${quoteId}/accept`)
    .set(as('client-1'))
    .send({ expectedAmount })
    .then((res) => res);

async function acceptedService() {
  await prisma.user.createMany({
    data: [
      { id: 'client-1', name: 'Clara Cliente', phoneNumber: CLIENT_PHONE },
      { id: 'op-a', phoneNumber: '+573000000602', role: 'OPERATOR' },
      { id: 'op-b', phoneNumber: '+573000000603', role: 'OPERATOR' },
    ],
  });
  const client = await prisma.clientProfile.create({
    data: { userId: 'client-1' },
  });
  await prisma.operatorProfile.createMany({
    data: ['a', 'b'].map((key) => ({
      id: `op-profile-${key}`,
      userId: `op-${key}`,
      truckType: 'grua',
      licensePlate: `AAA11${key === 'a' ? 1 : 2}`,
      available: true,
    })),
  });
  await prisma.service.create({
    data: {
      id: 'svc-1',
      clientProfileId: client.id,
      type: 'BREAKDOWN',
      status: 'QUOTED',
      originLat: 4.65,
      originLng: -74.1,
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  });
  await prisma.quote.createMany({
    data: [
      {
        id: 'quote-a',
        serviceId: 'svc-1',
        operatorProfileId: 'op-profile-a',
        amount: 200000,
      },
      {
        id: 'quote-b',
        serviceId: 'svc-1',
        operatorProfileId: 'op-profile-b',
        amount: 300000,
      },
    ],
  });
  expect((await accept('quote-a', 200000)).status).toBe(200);
  return prisma.payment.findUniqueOrThrow({ where: { serviceId: 'svc-1' } });
}

const init = (paymentId: string) =>
  request(app)
    .post(`/payments/${paymentId}/init`)
    .set(as('client-1'))
    .then((res) => res);

async function openAttempt(paymentId: string): Promise<string> {
  const res = await init(paymentId);
  expect(res.status).toBe(200);
  return res.body.reference;
}

const notice = (reference: string, overrides: Record<string, unknown> = {}) =>
  request(app)
    .post('/payments/webhook')
    .set('x-webhook-token', 'test-webhook-token')
    .send({
      reference,
      transactionId: `tx-${reference}`,
      amount: 20000,
      currency: 'COP',
      status: 'CONFIRMED',
      ...overrides,
    })
    .then((res) => res);

const cancel = () =>
  request(app)
    .patch('/services/svc-1/status')
    .set(as('client-1'))
    .send({ status: 'CANCELLED' })
    .then((res) => res);

const attempt = (reference: string) =>
  prisma.paymentAttempt.findUniqueOrThrow({ where: { reference } });

const cases = () => prisma.refundCase.findMany();

const caseLogs = () =>
  capture.lines
    .filter((line) => line.includes('refund_case_opened'))
    .map((line) => JSON.parse(line));

const afterDeadline = (dueAt: Date | null) => new Date(dueAt!.getTime() + 1000);

async function chargedAfterCancel() {
  const payment = await acceptedService();
  const reference = await openAttempt(payment.id);
  expect((await cancel()).status).toBe(200);
  expect((await notice(reference)).body.status).toBe('REFUND_PENDING');
  return attempt(reference);
}

async function chargedWithoutCase() {
  const charged = await chargedAfterCancel();
  await prisma.refundCase.deleteMany();
  return charged;
}

describe('cada cobro por devolver abre su caso (#246)', () => {
  it('fuera de plazo', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(afterDeadline(payment.dueAt));

    await notice(reference);

    expect(await cases()).toMatchObject([
      {
        paymentId: payment.id,
        attemptId: (await attempt(reference)).id,
        amount: 20000,
        currency: 'COP',
        reason: 'LATE',
        status: 'PENDING',
        note: null,
        closedAt: null,
        closedByUserId: null,
      },
    ]);
  });

  it('con el servicio cancelado', async () => {
    const charged = await chargedAfterCancel();

    expect(await cases()).toMatchObject([
      { attemptId: charged.id, reason: 'SERVICE_CHANGED', amount: 20000 },
    ]);
  });

  it('con otro valor, por lo que se cobró', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);

    await notice(reference, { amount: 15000 });

    expect(await cases()).toMatchObject([
      { reason: 'AMOUNT_MISMATCH', amount: 15000 },
    ]);
  });

  it('un segundo cobro del mismo intento, sin tocar el que confirmó', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    await notice(reference);
    expect(await cases()).toEqual([]);

    await notice(reference, { transactionId: 'tx-otra' });

    const extra = await attempt(`${reference}:tx-otra`);
    expect(await cases()).toMatchObject([
      { attemptId: extra.id, reason: 'DUPLICATE', amount: 20000 },
    ]);
  });

  it('con la cuenta del cliente ya eliminada', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    await cancel();
    await prisma.user.update({
      where: { id: 'client-1' },
      data: { deletedAt: new Date() },
    });

    await notice(reference);

    expect(await cases()).toHaveLength(1);
  });

  it('repetir el aviso no abre otro', async () => {
    const charged = await chargedAfterCancel();
    const before = await cases();

    await notice(charged.reference);

    expect(await cases()).toEqual(before);
    expect(caseLogs()).toHaveLength(1);
  });

  it('dos avisos iguales a la vez abren uno solo', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    await cancel();
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${payment.id} FOR UPDATE`,
    );

    const results = await race(
      () => notice(reference),
      () => notice(reference),
      release,
    );

    expect(results.map((r) => r.body.status)).toEqual([
      'REFUND_PENDING',
      'REFUND_PENDING',
    ]);
    expect(await cases()).toHaveLength(1);
  });

  it('el log no lleva datos personales', async () => {
    const charged = await chargedAfterCancel();
    const [opened] = await cases();

    expect(caseLogs()).toEqual([
      expect.objectContaining({
        event: 'refund_case_opened',
        paymentId: charged.paymentId,
        attemptId: charged.id,
        refundCaseId: opened!.id,
        amount: 20000,
        reason: 'SERVICE_CHANGED',
      }),
    ]);
    const line = JSON.stringify(caseLogs()[0]);
    expect(line).not.toContain(CLIENT_PHONE.slice(3));
    expect(line).not.toContain('Clara');
  });
});

describe('los cobros anteriores reciben su caso (#246)', () => {
  it('con el motivo, el valor y la fecha en que quedaron por devolver', async () => {
    const charged = await chargedWithoutCase();

    await expect(openMissingRefundCases()).resolves.toBe(1);

    expect(await cases()).toMatchObject([
      {
        paymentId: charged.paymentId,
        attemptId: charged.id,
        amount: 20000,
        currency: 'COP',
        reason: 'SERVICE_CHANGED',
        status: 'PENDING',
        createdAt: charged.updatedAt,
      },
    ]);
    expect(caseLogs().at(-1)).toMatchObject({ attemptId: charged.id });
  });

  it('repetirlo no duplica ni reabre un caso hecho', async () => {
    await chargedWithoutCase();
    await openMissingRefundCases();
    await prisma.refundCase.updateMany({ data: { status: 'DONE' } });
    const before = await cases();

    await expect(openMissingRefundCases()).resolves.toBe(0);

    expect(await cases()).toEqual(before);
  });

  it('dos procesos a la vez abren uno solo', async () => {
    await chargedWithoutCase();

    const opened = await Promise.all([
      openMissingRefundCases(),
      openMissingRefundCases(),
    ]);

    expect(opened.sort()).toEqual([0, 1]);
    expect(await cases()).toHaveLength(1);
  });

  it('no abre caso para un cobro que confirmó ni para uno rechazado', async () => {
    const payment = await acceptedService();
    await notice(await openAttempt(payment.id), { status: 'FAILED' });
    await request(app)
      .post(`/payments/${payment.id}/retry`)
      .set(as('client-1'));
    await notice(await openAttempt(payment.id));

    await expect(openMissingRefundCases()).resolves.toBe(0);
  });

  it('el barrido lo hace', async () => {
    await chargedWithoutCase();

    await sweepServices();

    expect(await cases()).toHaveLength(1);
  });
});

const deleteMe = (id: string) =>
  request(app)
    .delete('/api/me')
    .set(as(id))
    .then((res) => res);

const clientUser = () =>
  prisma.user.findUniqueOrThrow({ where: { id: 'client-1' } });

describe('eliminar la cuenta con una devolución pendiente (#246)', () => {
  it('responde 409 PENDING_REFUND y no cambia nada', async () => {
    await chargedAfterCancel();

    const res = await deleteMe('client-1');

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: 'PENDING_REFUND', amount: 20000 });
    expect(await clientUser()).toMatchObject({
      phoneNumber: CLIENT_PHONE,
      name: 'Clara Cliente',
      deletedAt: null,
    });
    expect(
      await prisma.service.findUniqueOrThrow({ where: { id: 'svc-1' } }),
    ).toMatchObject({ originLat: 4.65, originLng: -74.1 });
  });

  it('también si el cobro todavía no tiene caso', async () => {
    await chargedWithoutCase();

    const res = await deleteMe('client-1');

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: 'PENDING_REFUND', amount: 20000 });
  });

  it('suma todo lo pendiente, con caso o sin él, y no lo ya devuelto (#249)', async () => {
    const charged = await chargedAfterCancel();
    await notice(charged.reference, { transactionId: 'tx-2', amount: 7000 });
    await notice(charged.reference, { transactionId: 'tx-3', amount: 500 });
    await prisma.refundCase.deleteMany({ where: { amount: 7000 } });
    await prisma.refundCase.updateMany({
      where: { amount: 500 },
      data: { status: 'DONE' },
    });

    expect((await deleteMe('client-1')).body.amount).toBe(27000);
  });

  it('con la devolución hecha se elimina', async () => {
    await chargedAfterCancel();
    await prisma.refundCase.updateMany({ data: { status: 'DONE' } });

    expect((await deleteMe('client-1')).status).toBe(204);
    expect((await clientUser()).phoneNumber).toBeNull();
  });

  it('un caso por cancelar un servicio pagado también lo impide, solo al cliente', async () => {
    const payment = await acceptedService();
    await notice(await openAttempt(payment.id));
    const cancelled = await request(app)
      .post('/services/svc-1/cancel')
      .set(as('op-a'))
      .send({ expectedRefund: 'FULL' });
    expect(cancelled.status).toBe(200);

    expect((await deleteMe('client-1')).body.code).toBe('PENDING_REFUND');
    expect((await deleteMe('op-a')).status).toBe(204);
  });

  it('la devolución de otra persona no lo impide', async () => {
    await chargedAfterCancel();
    await prisma.user.create({
      data: {
        id: 'client-2',
        phoneNumber: '+573000000604',
        clientProfile: { create: {} },
      },
    });

    expect((await deleteMe('client-2')).status).toBe(204);
  });
});

describe('eliminar la cuenta a la vez que llega un pago tardío (#246)', () => {
  async function released() {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    await releaseOverdueServices(afterDeadline(payment.dueAt));
    return { payment, reference };
  }

  it('si el cobro va primero, el borrado espera y responde 409', async () => {
    const { payment, reference } = await released();
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${payment.id} FOR UPDATE`,
    );

    const [charge, deletion] = await race(
      () => notice(reference),
      () => deleteMe('client-1'),
      release,
    );

    expect(charge.body.status).toBe('REFUND_PENDING');
    expect(deletion.status).toBe(409);
    expect(deletion.body.code).toBe('PENDING_REFUND');
    expect((await clientUser()).phoneNumber).toBe(CLIENT_PHONE);
    expect(await cases()).toHaveLength(1);
  });

  it('si el borrado va primero, el cobro espera y abre su caso', async () => {
    const { reference } = await released();
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "Service" WHERE id = 'svc-1' FOR UPDATE`,
    );

    const [deletion, charge] = await race(
      () => deleteMe('client-1'),
      () => notice(reference),
      release,
    );

    expect(deletion.status).toBe(204);
    expect(charge.body.status).toBe('REFUND_PENDING');
    expect(await cases()).toHaveLength(1);
  });
});

const myCases = (id: string, query = '') =>
  request(app)
    .get(`/api/me/refund-cases${query}`)
    .set(as(id))
    .then((res) => res);

describe('el detalle del servicio y sus casos (#249)', () => {
  const detail = (id: string) =>
    request(app)
      .get('/services/svc-1')
      .set(as(id))
      .then((res) => res);

  it('trae los casos sin la nota, pendientes o hechos', async () => {
    await chargedAfterCancel();
    const [refundCase] = await cases();

    const pending = (await detail('client-1')).body;

    expect(pending.refundCases).toEqual([
      {
        id: refundCase!.id,
        serviceId: 'svc-1',
        amount: 20000,
        currency: 'COP',
        reason: 'SERVICE_CHANGED',
        status: 'PENDING',
        createdAt: refundCase!.createdAt.toISOString(),
        closedAt: null,
        dueDate: refundDueDate(refundCase!.createdAt),
      },
    ]);

    await prisma.refundCase.updateMany({
      data: { status: 'DONE', note: 'Nota interna', closedAt: new Date() },
    });
    const done = (await detail('client-1')).body;

    expect(done.refundCases).toMatchObject([{ status: 'DONE' }]);
    expect(JSON.stringify(done)).not.toContain('Nota interna');
  });

  it('el operador asignado no los recibe', async () => {
    const payment = await acceptedService();
    await notice(await openAttempt(payment.id));
    await request(app)
      .post('/services/svc-1/cancel')
      .set(as('op-a'))
      .send({ expectedRefund: 'FULL' });

    const res = await detail('op-a');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');
    expect(res.body).not.toHaveProperty('refundCases');
  });
});

describe('el cliente ve sus casos (#246)', () => {
  it('con el servicio, el valor, el motivo y el estado, sin datos internos', async () => {
    await chargedAfterCancel();
    const closedAt = new Date('2026-12-28T15:00:00.000Z');
    await prisma.refundCase.updateMany({
      data: { status: 'DONE', note: 'Nota interna', closedAt },
    });
    const [refundCase] = await cases();
    const service = await prisma.service.findUniqueOrThrow({
      where: { id: 'svc-1' },
    });

    const res = await myCases('client-1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [
        {
          id: refundCase!.id,
          serviceId: 'svc-1',
          amount: 20000,
          currency: 'COP',
          reason: 'SERVICE_CHANGED',
          status: 'DONE',
          createdAt: refundCase!.createdAt.toISOString(),
          closedAt: closedAt.toISOString(),
          dueDate: refundDueDate(refundCase!.createdAt),
          serviceType: 'BREAKDOWN',
          serviceCreatedAt: service.createdAt.toISOString(),
        },
      ],
      nextCursor: null,
    });
  });

  it('no ve los de otra persona, ni el operador los de su cliente', async () => {
    await chargedAfterCancel();
    await prisma.user.create({
      data: {
        id: 'client-2',
        phoneNumber: '+573000000604',
        clientProfile: { create: {} },
      },
    });

    const empty = { items: [], nextCursor: null };
    expect((await myCases('client-2')).body).toEqual(empty);
    expect((await myCases('op-a')).body).toEqual(empty);
  });

  it('va del más reciente al más antiguo, por páginas', async () => {
    const charged = await chargedAfterCancel();
    await notice(charged.reference, { transactionId: 'tx-otra' });
    const [older, newer] = await prisma.refundCase.findMany({
      orderBy: { createdAt: 'asc' },
    });

    const first = await myCases('client-1', '?limit=1');
    const second = await myCases(
      'client-1',
      `?limit=1&cursor=${first.body.nextCursor}`,
    );

    expect(first.body.items).toMatchObject([{ id: newer!.id }]);
    expect(second.body).toMatchObject({
      items: [{ id: older!.id }],
      nextCursor: null,
    });
  });

  it.each(['?userId=client-1', '?limit=0', '?limit=101', '?cursor=abc'])(
    'rechaza %s con 400',
    async (query) => {
      expect((await myCases('client-1', query)).status).toBe(400);
    },
  );

  it('sin sesión responde 401', async () => {
    expect((await request(app).get('/api/me/refund-cases')).status).toBe(401);
  });
});
