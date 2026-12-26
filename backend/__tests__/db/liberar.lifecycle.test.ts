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
import { env } from '../../src/lib/env';
import {
  configFlagStore,
  setFeatureFlagStore,
} from '../../src/lib/featureFlags';
import { releaseOverdueServices } from '../../src/jobs/serviceExpiry.job';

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
vi.mock('../../src/lib/notifications', () => ({ notifyClient: vi.fn() }));

const app = createApp();
const MINUTE = 60_000;
const DEADLINE = 10 * MINUTE;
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

async function quotedService({ otherQuote = false } = {}) {
  await prisma.user.createMany({
    data: [
      { id: 'client-1', phoneNumber: '+573000000501' },
      { id: 'op-a', phoneNumber: '+573000000502', role: 'OPERATOR' },
      { id: 'op-b', phoneNumber: '+573000000503', role: 'OPERATOR' },
    ],
  });
  const client = await prisma.clientProfile.create({
    data: { userId: 'client-1' },
  });
  for (const [id, userId, plate] of [
    ['op-profile-a', 'op-a', 'AAA111'],
    ['op-profile-b', 'op-b', 'BBB222'],
  ]) {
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
  await prisma.service.create({
    data: {
      id: 'svc-1',
      clientProfileId: client.id,
      type: 'BREAKDOWN',
      status: 'QUOTED',
      originLat: 4.65,
      originLng: -74.1,
      expiresAt: new Date(Date.now() + 2 * MINUTE),
    },
  });
  await prisma.quote.create({
    data: {
      id: 'quote-a',
      serviceId: 'svc-1',
      operatorProfileId: 'op-profile-a',
      amount: 200000,
    },
  });
  if (otherQuote) {
    await prisma.quote.create({
      data: {
        id: 'quote-b',
        serviceId: 'svc-1',
        operatorProfileId: 'op-profile-b',
        amount: 300000,
      },
    });
  }
}

const accept = (quoteId: string, expectedAmount: number) =>
  request(app)
    .post(`/quotes/${quoteId}/accept`)
    .set(as('client-1'))
    .send({ expectedAmount })
    .then((res) => res);

async function acceptedService(options?: { otherQuote?: boolean }) {
  await quotedService(options);
  expect((await accept('quote-a', 200000)).status).toBe(200);
  return prisma.payment.findUniqueOrThrow({ where: { serviceId: 'svc-1' } });
}

const service = () =>
  prisma.service.findUniqueOrThrow({
    where: { id: 'svc-1' },
    include: { payment: true, quotes: { orderBy: { id: 'asc' } } },
  });

const simulate = (paymentId: string, result: 'approved' | 'rejected') =>
  request(app)
    .post(`/payments/${paymentId}/simulate`)
    .set(as('client-1'))
    .send({ result })
    .then((res) => res);

const withdraw = (user: string, id = 'svc-1') =>
  request(app)
    .post(`/services/${id}/withdraw`)
    .set(as(user))
    .then((res) => res);

const afterDeadline = (dueAt: Date | null) => new Date(dueAt!.getTime() + 1000);

describe('la hora límite se fija al aceptar (#233)', () => {
  it('es la hora de aceptar más 10 minutos', async () => {
    const before = Date.now();
    const payment = await acceptedService();

    expect(payment.dueAt).not.toBeNull();
    expect(payment.dueAt!.getTime()).toBeGreaterThanOrEqual(before + DEADLINE);
    expect(payment.dueAt!.getTime()).toBeLessThanOrEqual(Date.now() + DEADLINE);
  });

  it.each(['client-1', 'op-a'])('el detalle la entrega a %s', async (user) => {
    const payment = await acceptedService();

    const res = await request(app).get('/services/svc-1').set(as(user));

    expect(res.status).toBe(200);
    expect(res.body.payment.dueAt).toBe(payment.dueAt!.toISOString());
  });
});

describe('el barrido libera al operador cuando vence el plazo (#233)', () => {
  it('sin otras cotizaciones: queda PENDING, sin operador ni cotización', async () => {
    const payment = await acceptedService();
    const now = afterDeadline(payment.dueAt);

    await expect(releaseOverdueServices(now)).resolves.toBe(1);

    const released = await service();
    expect(released).toMatchObject({
      status: 'PENDING',
      assignedOperatorProfileId: null,
      acceptedQuoteId: null,
      payment: { status: 'FAILED' },
      quotes: [],
    });
    expect(released.expiresAt.getTime()).toBe(
      now.getTime() + env.SERVICE_TIMEOUT_MINUTES * MINUTE,
    );
  });

  it('con otra cotización: queda QUOTED con la del otro operador', async () => {
    const payment = await acceptedService({ otherQuote: true });

    await releaseOverdueServices(afterDeadline(payment.dueAt));

    const released = await service();
    expect(released.status).toBe('QUOTED');
    expect(released.quotes.map((q) => q.id)).toEqual(['quote-b']);
  });

  it('antes de la hora límite no libera nada', async () => {
    const payment = await acceptedService();

    await expect(
      releaseOverdueServices(new Date(payment.dueAt!.getTime() - 1000)),
    ).resolves.toBe(0);

    expect(await service()).toMatchObject({
      status: 'AWAITING_PAYMENT',
      assignedOperatorProfileId: 'op-profile-a',
      payment: { status: 'PENDING' },
    });
  });

  it('un pago rechazado también se libera al vencer', async () => {
    const payment = await acceptedService();
    await simulate(payment.id, 'rejected');

    await expect(
      releaseOverdueServices(afterDeadline(payment.dueAt)),
    ).resolves.toBe(1);
    expect((await service()).status).toBe('PENDING');
  });

  it('un servicio pagado no se libera', async () => {
    const payment = await acceptedService();
    expect((await simulate(payment.id, 'approved')).status).toBe(200);

    await expect(
      releaseOverdueServices(afterDeadline(payment.dueAt)),
    ).resolves.toBe(0);
    expect((await service()).status).toBe('ACTIVE');
  });

  it('la solicitud vuelve a aparecer en cercanos para el operador liberado', async () => {
    const payment = await acceptedService();
    await releaseOverdueServices(afterDeadline(payment.dueAt));

    const res = await request(app)
      .get('/services/nearby')
      .query({ lat: 4.65, lng: -74.1 })
      .set(as('op-a'));

    expect(res.status).toBe(200);
    expect(res.body.map((s: { id: string }) => s.id)).toEqual(['svc-1']);
  });
});

describe('el operador se retira antes del pago (#233)', () => {
  it('el operador asignado se retira y el servicio se libera', async () => {
    await acceptedService({ otherQuote: true });

    const res = await withdraw('op-a');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'svc-1', status: 'QUOTED' });
    expect(await service()).toMatchObject({
      status: 'QUOTED',
      assignedOperatorProfileId: null,
      acceptedQuoteId: null,
      payment: { status: 'FAILED' },
    });
  });

  it('otro operador recibe 404 y nada cambia', async () => {
    await acceptedService({ otherQuote: true });

    expect((await withdraw('op-b')).status).toBe(404);
    expect((await withdraw('op-a', 'no-existe')).status).toBe(404);
    expect((await service()).status).toBe('AWAITING_PAYMENT');
  });

  it('el cliente no se retira', async () => {
    await acceptedService();

    expect((await withdraw('client-1')).status).toBe(403);
    expect((await service()).status).toBe('AWAITING_PAYMENT');
  });

  it('con el servicio pagado responde 409', async () => {
    const payment = await acceptedService();
    await simulate(payment.id, 'approved');

    expect((await withdraw('op-a')).status).toBe(409);
    expect((await service()).status).toBe('ACTIVE');
  });
});

describe('después de liberar se cotiza y se acepta otra vez (#233)', () => {
  it('el operador liberado cotiza y el cliente acepta con los importes nuevos', async () => {
    const first = await acceptedService();
    await withdraw('op-a');

    const quote = await request(app)
      .post('/services/svc-1/quotes')
      .set(as('op-a'))
      .send({ amount: 250000, estimatedMinutes: 20 });
    expect(quote.status).toBe(201);

    const before = Date.now();
    expect((await accept(quote.body.id, 250000)).status).toBe(200);

    const again = await service();
    expect(again).toMatchObject({
      status: 'AWAITING_PAYMENT',
      assignedOperatorProfileId: 'op-profile-a',
      payment: {
        id: first.id,
        status: 'PENDING',
        amount: 250000,
        commission: 25000,
        operatorAmount: 225000,
      },
    });
    expect(again.payment!.dueAt!.getTime()).toBeGreaterThanOrEqual(
      before + DEADLINE,
    );
  });

  it('el cliente acepta la cotización de otro operador', async () => {
    const payment = await acceptedService({ otherQuote: true });
    await releaseOverdueServices(afterDeadline(payment.dueAt));

    expect((await accept('quote-b', 300000)).status).toBe(200);
    expect(await service()).toMatchObject({
      status: 'AWAITING_PAYMENT',
      assignedOperatorProfileId: 'op-profile-b',
      payment: { status: 'PENDING', amount: 300000, commission: 30000 },
    });
  });
});

describe('no se confirma un pago después de la hora límite (#233)', () => {
  it('aunque el barrido no haya pasado, responde 409 PAYMENT_EXPIRED', async () => {
    const payment = await acceptedService();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(afterDeadline(payment.dueAt));

    const res = await simulate(payment.id, 'approved');

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PAYMENT_EXPIRED');
    expect(await service()).toMatchObject({
      status: 'AWAITING_PAYMENT',
      payment: { status: 'PENDING' },
    });
  });

  it('no reabre un pago rechazado después de la hora límite', async () => {
    const payment = await acceptedService();
    await simulate(payment.id, 'rejected');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(afterDeadline(payment.dueAt));

    const retry = await request(app)
      .post(`/payments/${payment.id}/retry`)
      .set(as('client-1'));

    expect(retry.status).toBe(409);
    expect((await service()).payment!.status).toBe('FAILED');
  });
});

describe('un pago que se cruza con la liberación deja un solo resultado (#233)', () => {
  const holdPayment = (paymentId: string) =>
    holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${paymentId} FOR UPDATE`,
    );

  const released = {
    status: 'PENDING',
    assignedOperatorProfileId: null,
    payment: { status: 'FAILED' },
  };
  const paid = {
    status: 'ACTIVE',
    assignedOperatorProfileId: 'op-profile-a',
    payment: { status: 'CONFIRMED' },
  };

  it('si el barrido llega primero, el pago recibe 409', async () => {
    const payment = await acceptedService();
    const release = await holdPayment(payment.id);

    const [swept, confirm] = await race(
      () => releaseOverdueServices(afterDeadline(payment.dueAt)),
      () => simulate(payment.id, 'approved'),
      release,
    );

    expect(swept).toBe(1);
    expect(confirm.status).toBe(409);
    expect(await service()).toMatchObject(released);
  });

  it('si el pago llega primero, el barrido no libera nada', async () => {
    const payment = await acceptedService();
    const release = await holdPayment(payment.id);

    const [confirm, swept] = await race(
      () => simulate(payment.id, 'approved'),
      () => releaseOverdueServices(afterDeadline(payment.dueAt)),
      release,
    );

    expect(confirm.status).toBe(200);
    expect(swept).toBe(0);
    expect(await service()).toMatchObject(paid);
  });

  it('si el retiro llega primero, el pago recibe 409', async () => {
    const payment = await acceptedService();
    const release = await holdPayment(payment.id);

    const [out, confirm] = await race(
      () => withdraw('op-a'),
      () => simulate(payment.id, 'approved'),
      release,
    );

    expect(out.status).toBe(200);
    expect(confirm.status).toBe(409);
    expect(await service()).toMatchObject(released);
  });

  it('si el pago llega primero, el retiro recibe 409', async () => {
    const payment = await acceptedService();
    const release = await holdPayment(payment.id);

    const [confirm, out] = await race(
      () => simulate(payment.id, 'approved'),
      () => withdraw('op-a'),
      release,
    );

    expect(confirm.status).toBe(200);
    expect(out.status).toBe(409);
    expect(await service()).toMatchObject(paid);
  });
});
