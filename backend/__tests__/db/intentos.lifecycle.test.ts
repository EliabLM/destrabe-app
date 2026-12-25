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
import { holdRow, race } from './race';
import { createApp } from '../../src/app';
import { releaseOverdueServices } from '../../src/jobs/serviceExpiry.job';
import { env } from '../../src/lib/env';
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

const simulate = (paymentId: string, result: 'approved' | 'rejected') =>
  request(app)
    .post(`/payments/${paymentId}/simulate`)
    .set(as('client-1'))
    .send({ result })
    .then((res) => res);

const retry = (paymentId: string) =>
  request(app)
    .post(`/payments/${paymentId}/retry`)
    .set(as('client-1'))
    .then((res) => res);

const cancel = () =>
  request(app)
    .patch('/services/svc-1/status')
    .set(as('client-1'))
    .send({ status: 'CANCELLED' })
    .then((res) => res);

const service = () =>
  prisma.service.findUniqueOrThrow({
    where: { id: 'svc-1' },
    include: { payment: true },
  });

const attempts = () =>
  prisma.paymentAttempt.findMany({ orderBy: { createdAt: 'asc' } });

const attempt = (reference: string) =>
  prisma.paymentAttempt.findUniqueOrThrow({ where: { reference } });

const refundLogs = () =>
  capture.lines.filter((line) => line.includes('payment_refund_pending'));

const afterDeadline = (dueAt: Date | null) => new Date(dueAt!.getTime() + 1000);

const awaiting = {
  status: 'AWAITING_PAYMENT',
  payment: { status: 'PENDING' },
};
const paid = { status: 'ACTIVE', payment: { status: 'CONFIRMED' } };

describe('iniciar el pago guarda un intento (#234)', () => {
  it('con referencia propia, el valor de la reserva y la moneda', async () => {
    const payment = await acceptedService();

    const reference = await openAttempt(payment.id);

    expect(await attempts()).toMatchObject([
      {
        paymentId: payment.id,
        reference,
        amount: 20000,
        currency: 'COP',
        status: 'PENDING',
        transactionId: null,
        refundReason: null,
      },
    ]);
  });

  it('pedir pagar otra vez reutiliza el intento abierto', async () => {
    const payment = await acceptedService();

    const first = await openAttempt(payment.id);

    expect(await openAttempt(payment.id)).toBe(first);
    expect(await attempts()).toHaveLength(1);
  });

  it('dos inicios simultáneos dejan un solo intento', async () => {
    const payment = await acceptedService();

    const results = await Promise.all([init(payment.id), init(payment.id)]);

    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(results[0].body.reference).toBe(results[1].body.reference);
    expect(await attempts()).toHaveLength(1);
  });

  it('tras un rechazo crea otro con otra referencia', async () => {
    const payment = await acceptedService();
    const first = await openAttempt(payment.id);
    const rejected = await notice(first, { status: 'FAILED' });
    expect(rejected.body).toEqual({ status: 'DECLINED' });
    expect((await service()).payment!.status).toBe('FAILED');
    expect((await init(payment.id)).status).toBe(409);

    expect((await retry(payment.id)).status).toBe(200);
    const second = await openAttempt(payment.id);

    expect(second).not.toBe(first);
    expect((await attempts()).map((a) => a.status)).toEqual([
      'DECLINED',
      'PENDING',
    ]);
  });

  it('después de la hora límite no abre un intento', async () => {
    const payment = await acceptedService();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(afterDeadline(payment.dueAt));

    const res = await init(payment.id);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PAYMENT_EXPIRED');
    expect(await attempts()).toEqual([]);
  });

  it('un intento con un valor que ya no es el de la reserva no se reutiliza', async () => {
    const payment = await acceptedService();
    const first = await openAttempt(payment.id);
    await prisma.payment.update({
      where: { id: payment.id },
      data: { commission: 25000 },
    });

    const second = await openAttempt(payment.id);

    expect(second).not.toBe(first);
    expect(await attempts()).toMatchObject([
      { status: 'CLOSED', amount: 20000 },
      { status: 'PENDING', amount: 25000 },
    ]);
  });
});

describe('solo confirma el aviso que coincide con el intento (#234)', () => {
  it('con la referencia, el valor y la moneda correctos activa el servicio', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);

    const res = await notice(reference);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'APPROVED' });
    expect(await service()).toMatchObject(paid);
    expect(await attempt(reference)).toMatchObject({
      status: 'APPROVED',
      transactionId: `tx-${reference}`,
      receivedAmount: 20000,
      receivedCurrency: 'COP',
      refundReason: null,
    });
    expect(refundLogs()).toEqual([]);
  });

  it.each([
    ['el valor', { amount: 19999 }],
    ['la moneda', { currency: 'USD' }],
  ])('si no coincide %s queda pendiente de devolución', async (_n, wrong) => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);

    const res = await notice(reference, wrong);

    expect(res.body).toEqual({ status: 'REFUND_PENDING' });
    expect(await service()).toMatchObject(awaiting);
    expect(await attempt(reference)).toMatchObject({
      status: 'REFUND_PENDING',
      refundReason: 'AMOUNT_MISMATCH',
      amount: 20000,
      receivedAmount: wrong.amount ?? 20000,
      receivedCurrency: wrong.currency ?? 'COP',
    });
    expect(await openAttempt(payment.id)).not.toBe(reference);
  });

  it('una referencia desconocida responde 404 y deja registro', async () => {
    const res = await notice('no-existe');

    expect(res.status).toBe(404);
    const [line] = capture.lines.filter((l) =>
      l.includes('payment_unknown_reference'),
    );
    expect(JSON.parse(line!)).toMatchObject({
      reference: 'no-existe',
      transactionId: 'tx-no-existe',
    });
  });

  it.each(['reference', 'transactionId', 'amount', 'currency', 'status'])(
    'sin %s responde 400 y nada cambia',
    async (field) => {
      const payment = await acceptedService();
      const reference = await openAttempt(payment.id);

      const res = await notice(reference, { [field]: undefined });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect((await attempt(reference)).status).toBe('PENDING');
    },
  );
});

describe('un cobro que no puede confirmar queda por devolver (#234)', () => {
  it('fuera de plazo, aunque el barrido no haya pasado', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(afterDeadline(payment.dueAt));

    const res = await notice(reference);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'REFUND_PENDING' });
    expect((await attempt(reference)).refundReason).toBe('LATE');
    expect(await service()).toMatchObject(awaiting);
  });

  it('con el servicio cancelado', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    expect((await cancel()).status).toBe(200);
    expect((await attempt(reference)).status).toBe('CLOSED');

    expect((await notice(reference)).body.status).toBe('REFUND_PENDING');

    expect((await attempt(reference)).refundReason).toBe('SERVICE_CHANGED');
    expect(await service()).toMatchObject({
      status: 'CANCELLED',
      payment: { status: 'FAILED' },
    });
  });

  it('con la cuenta del cliente ya eliminada', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    await cancel();
    await prisma.user.update({
      where: { id: 'client-1' },
      data: { deletedAt: new Date() },
    });

    expect((await notice(reference)).body.status).toBe('REFUND_PENDING');
  });

  it('el intento de una aceptación anterior no confirma la nueva', async () => {
    const payment = await acceptedService();
    const old = await openAttempt(payment.id);
    await releaseOverdueServices(afterDeadline(payment.dueAt));
    expect((await attempt(old)).status).toBe('CLOSED');
    expect((await accept('quote-b', 300000)).status).toBe(200);

    expect((await notice(old)).body.status).toBe('REFUND_PENDING');

    expect(await attempt(old)).toMatchObject({
      amount: 20000,
      refundReason: 'LATE',
    });
    expect(await service()).toMatchObject({
      ...awaiting,
      payment: { id: payment.id, status: 'PENDING', commission: 30000 },
    });
    const current = await openAttempt(payment.id);
    await notice(current, { amount: 30000 });
    expect(await service()).toMatchObject(paid);
  });

  it('#238: el cliente ve el que llegó después del plazo', async () => {
    const payment = await acceptedService();
    const old = await openAttempt(payment.id);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(afterDeadline(payment.dueAt));
    await releaseOverdueServices();
    await notice(old);

    const res = await request(app).get('/services/svc-1').set(as('client-1'));

    expect(res.body).toMatchObject({
      status: 'QUOTED',
      refund: { amount: 20000, late: true },
    });
  });

  it('el rechazo tardío de un intento anterior no toca el pago nuevo', async () => {
    const payment = await acceptedService();
    const old = await openAttempt(payment.id);
    await releaseOverdueServices(afterDeadline(payment.dueAt));
    await accept('quote-b', 300000);

    const res = await notice(old, { status: 'FAILED' });

    expect(res.body).toEqual({ status: 'CLOSED' });
    expect(await service()).toMatchObject(awaiting);
  });

  it('un segundo pago aprobado del mismo servicio', async () => {
    const payment = await acceptedService();
    const first = await openAttempt(payment.id);
    await notice(first, { status: 'FAILED' });
    await retry(payment.id);
    const second = await openAttempt(payment.id);
    expect((await notice(second)).body.status).toBe('APPROVED');

    expect((await notice(first)).body.status).toBe('REFUND_PENDING');

    expect((await attempt(first)).refundReason).toBe('DUPLICATE');
    expect((await attempt(second)).status).toBe('APPROVED');
    expect(await service()).toMatchObject(paid);
  });

  it('otra transacción aprobada con la misma referencia queda en su propia fila', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    await notice(reference);

    const other = { transactionId: 'tx-otra' };
    expect((await notice(reference, other)).body.status).toBe('REFUND_PENDING');
    expect((await notice(reference, other)).body.status).toBe('REFUND_PENDING');

    expect(await attempts()).toMatchObject([
      { reference, status: 'APPROVED', transactionId: `tx-${reference}` },
      {
        status: 'REFUND_PENDING',
        refundReason: 'DUPLICATE',
        transactionId: 'tx-otra',
        receivedAmount: 20000,
      },
    ]);
    expect(refundLogs()).toHaveLength(1);
    expect(await service()).toMatchObject(paid);
  });

  it('deja una línea en el log sin datos personales', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    await cancel();

    await notice(reference);

    expect(refundLogs()).toHaveLength(1);
    const line = JSON.parse(refundLogs()[0]!);
    expect(line).toMatchObject({
      event: 'payment_refund_pending',
      serviceId: 'svc-1',
      paymentId: payment.id,
      attemptId: (await attempt(reference)).id,
      amount: 20000,
      currency: 'COP',
      reason: 'SERVICE_CHANGED',
    });
    expect(refundLogs()[0]).not.toContain(CLIENT_PHONE.slice(3));
    expect(refundLogs()[0]).not.toContain('Clara');
  });
});

describe('un aviso repetido no cambia nada (#234)', () => {
  it('aprobado dos veces, una después de la otra', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    await notice(reference);
    const before = await attempts();

    const res = await notice(reference);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'APPROVED' });
    expect(await attempts()).toEqual(before);
  });

  it('pendiente de devolución dos veces: una sola línea en el log', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    await cancel();
    await notice(reference);
    const before = await attempts();

    expect((await notice(reference)).body.status).toBe('REFUND_PENDING');

    expect(await attempts()).toEqual(before);
    expect(refundLogs()).toHaveLength(1);
  });

  it('dos avisos simultáneos confirman una sola vez', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${payment.id} FOR UPDATE`,
    );

    const results = await race(
      () => notice(reference),
      () => notice(reference),
      release,
    );

    expect(results.map((r) => [r.status, r.body.status])).toEqual([
      [200, 'APPROVED'],
      [200, 'APPROVED'],
    ]);
    expect(await attempts()).toMatchObject([{ status: 'APPROVED' }]);
    expect(refundLogs()).toEqual([]);
    expect(await service()).toMatchObject(paid);
  });

  it('dos intentos aprobados a la vez: uno confirma y el otro se devuelve', async () => {
    const payment = await acceptedService();
    const first = await openAttempt(payment.id);
    await notice(first, { status: 'FAILED' });
    await retry(payment.id);
    const second = await openAttempt(payment.id);
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${payment.id} FOR UPDATE`,
    );

    await race(
      () => notice(second),
      () => notice(first),
      release,
    );

    expect((await attempt(second)).status).toBe('APPROVED');
    expect(await attempt(first)).toMatchObject({
      status: 'REFUND_PENDING',
      refundReason: 'DUPLICATE',
    });
    expect(await service()).toMatchObject(paid);
  });
});

describe('un aviso que se cruza con la cancelación deja rastro (#234)', () => {
  it('si la cancelación llega primero, el cobro queda por devolver', async () => {
    const payment = await acceptedService();
    const reference = await openAttempt(payment.id);
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${payment.id} FOR UPDATE`,
    );

    const [cancelled, late] = await race(
      cancel,
      () => notice(reference),
      release,
    );

    expect(cancelled.status).toBe(200);
    expect(late.body).toEqual({ status: 'REFUND_PENDING' });
    expect((await service()).status).toBe('CANCELLED');
  });
});

describe('el pago simulado usa los mismos intentos (#234)', () => {
  it('sin iniciar antes, crea el intento y lo aprueba', async () => {
    const payment = await acceptedService();

    const res = await simulate(payment.id, 'approved');

    expect(res.body).toEqual({ id: payment.id, status: 'CONFIRMED' });
    expect(await attempts()).toMatchObject([
      { status: 'APPROVED', amount: 20000, receivedAmount: 20000 },
    ]);
  });

  it('usa el intento ya abierto; tras el rechazo y el reintento crea otro', async () => {
    const payment = await acceptedService();
    const first = await openAttempt(payment.id);

    expect((await simulate(payment.id, 'rejected')).body.status).toBe('FAILED');
    await retry(payment.id);
    expect((await simulate(payment.id, 'approved')).body.status).toBe(
      'CONFIRMED',
    );

    expect(await attempts()).toMatchObject([
      { reference: first, status: 'DECLINED' },
      { status: 'APPROVED' },
    ]);
  });
});
