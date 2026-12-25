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
import { paymentNotice, prisma, resetDb } from './helpers';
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
vi.mock('../../src/lib/notifications', () => ({ notifyClient: vi.fn() }));

const app = createApp();
const originalGateway = env.PAYMENT_GATEWAY;
const originalRate = env.PAYMENT_COMMISSION_RATE;

beforeEach(async () => {
  await resetDb();
  env.PAYMENT_GATEWAY = 'stub';
  env.PAYMENT_COMMISSION_RATE = 10;
  setFeatureFlagStore(configFlagStore({ pagoSimulado: { mode: 'all' } }));
});

afterEach(() => {
  env.PAYMENT_GATEWAY = originalGateway;
  env.PAYMENT_COMMISSION_RATE = originalRate;
  setFeatureFlagStore(configFlagStore({}));
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

const as = (id: string) => ({ Authorization: `Bearer ${id}` });

async function quotedService() {
  await prisma.user.createMany({
    data: [
      { id: 'client-1', phoneNumber: '+573000000401' },
      { id: 'client-2', phoneNumber: '+573000000402' },
      { id: 'op-a', phoneNumber: '+573000000403', role: 'OPERATOR' },
      { id: 'admin-1', phoneNumber: '+573000000404', role: 'ADMIN' },
    ],
  });
  const client = await prisma.clientProfile.create({
    data: { userId: 'client-1' },
  });
  await prisma.operatorProfile.create({
    data: {
      id: 'op-profile-a',
      userId: 'op-a',
      truckType: 'grua',
      licensePlate: 'AAA111',
      available: true,
    },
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
  await prisma.quote.create({
    data: {
      id: 'quote-1',
      serviceId: 'svc-1',
      operatorProfileId: 'op-profile-a',
      amount: 200000,
    },
  });
}

async function acceptedService() {
  await quotedService();
  const res = await request(app)
    .post('/quotes/quote-1/accept')
    .set(as('client-1'))
    .send({ expectedAmount: 200000 });
  expect(res.status).toBe(200);
  const payment = await prisma.payment.findUniqueOrThrow({
    where: { serviceId: 'svc-1' },
  });
  return payment.id;
}

const service = () =>
  prisma.service.findUniqueOrThrow({
    where: { id: 'svc-1' },
    include: { payment: true },
  });

const simulate = (paymentId: string, result: 'approved' | 'rejected') =>
  request(app)
    .post(`/payments/${paymentId}/simulate`)
    .set(as('client-1'))
    .send({ result })
    .then((res) => res);

const patchStatus = (user: string, status: string) =>
  request(app)
    .patch('/services/svc-1/status')
    .set(as(user))
    .send({ status })
    .then((res) => res);

describe('aceptar deja el servicio por confirmar (#231)', () => {
  it('fija el operador y los importes de la reserva', async () => {
    await quotedService();

    const res = await request(app)
      .post('/quotes/quote-1/accept')
      .set(as('client-1'))
      .send({ expectedAmount: 200000 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'AWAITING_PAYMENT',
      acceptedQuoteId: 'quote-1',
      assignedOperatorProfileId: 'op-profile-a',
    });
    expect((await service()).payment).toMatchObject({
      status: 'PENDING',
      amount: 200000,
      commission: 20000,
      operatorAmount: 180000,
    });
  });

  it('aceptar otra vez responde 409 ALREADY_ACCEPTED', async () => {
    await acceptedService();

    const res = await request(app)
      .post('/quotes/quote-1/accept')
      .set(as('client-1'))
      .send({ expectedAmount: 200000 });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ALREADY_ACCEPTED');
  });
});

describe('se cobra la reserva guardada al aceptar (#231)', () => {
  it('init cobra la comisión, aunque la tasa cambie después', async () => {
    const paymentId = await acceptedService();
    env.PAYMENT_COMMISSION_RATE = 25;

    const res = await request(app)
      .post(`/payments/${paymentId}/init`)
      .set(as('client-1'));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ amount: 20000, simulated: true });
  });
});

describe('solo un pago confirmado activa el servicio (#231)', () => {
  it.each([
    ['client-1', 409],
    ['op-a', 403],
    ['admin-1', 403],
  ])(
    'PATCH a ACTIVE como %s responde %i y no cambia nada',
    async (user, code) => {
      await acceptedService();

      expect((await patchStatus(user, 'ACTIVE')).status).toBe(code);
      expect((await service()).status).toBe('AWAITING_PAYMENT');
    },
  );

  it('el webhook confirmado activa el servicio', async () => {
    const paymentId = await acceptedService();
    await request(app).post(`/payments/${paymentId}/init`).set(as('client-1'));

    const res = await request(app)
      .post('/payments/webhook')
      .set('x-webhook-token', 'test-webhook-token')
      .send(await paymentNotice(paymentId));

    expect(res.status).toBe(200);
    expect(await service()).toMatchObject({
      status: 'ACTIVE',
      payment: { status: 'CONFIRMED' },
    });
  });

  it('recorrido de la demo: rechazo, reintento sin flag, aprobación y fin', async () => {
    const paymentId = await acceptedService();

    expect((await simulate(paymentId, 'rejected')).body.status).toBe('FAILED');
    expect(await service()).toMatchObject({
      status: 'AWAITING_PAYMENT',
      payment: { status: 'FAILED' },
    });
    expect((await patchStatus('op-a', 'COMPLETED')).status).toBe(409);

    const retry = await request(app)
      .post(`/payments/${paymentId}/retry`)
      .set(as('client-1'));
    expect(retry.status).toBe(200);

    expect((await simulate(paymentId, 'approved')).body.status).toBe(
      'CONFIRMED',
    );
    expect((await service()).status).toBe('ACTIVE');

    const done = await patchStatus('op-a', 'COMPLETED');
    expect(done.status).toBe(200);
    expect(done.body.status).toBe('COMPLETED');
  });
});

describe('el cliente cancela antes de pagar (#231)', () => {
  it('sin flag: el servicio queda CANCELLED y el pago FAILED', async () => {
    const paymentId = await acceptedService();

    const res = await patchStatus('client-1', 'CANCELLED');

    expect(res.status).toBe(200);
    expect(await service()).toMatchObject({
      status: 'CANCELLED',
      payment: { status: 'FAILED' },
    });
    expect((await simulate(paymentId, 'approved')).status).toBe(409);
    const retry = await request(app)
      .post(`/payments/${paymentId}/retry`)
      .set(as('client-1'));
    expect(retry.status).toBe(409);
  });

  it('otro cliente recibe 404 y nada cambia', async () => {
    await acceptedService();

    expect((await patchStatus('client-2', 'CANCELLED')).status).toBe(404);
    expect((await service()).status).toBe('AWAITING_PAYMENT');
  });

  it('un servicio pagado no se cancela', async () => {
    const paymentId = await acceptedService();
    await simulate(paymentId, 'approved');

    expect((await patchStatus('client-1', 'CANCELLED')).status).toBe(409);
    expect((await service()).status).toBe('ACTIVE');
  });
});

describe('cancelación y confirmación cruzadas: gana una sola (#231)', () => {
  const holdPayment = (paymentId: string) =>
    holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${paymentId} FOR UPDATE`,
    );

  it('si la cancelación llega primero, la confirmación recibe 409', async () => {
    const paymentId = await acceptedService();
    const release = await holdPayment(paymentId);

    const [cancel, confirm] = await race(
      () => patchStatus('client-1', 'CANCELLED'),
      () => simulate(paymentId, 'approved'),
      release,
    );

    expect(cancel.status).toBe(200);
    expect(confirm.status).toBe(409);
    expect(await service()).toMatchObject({
      status: 'CANCELLED',
      payment: { status: 'FAILED' },
    });
  });

  it('si la confirmación llega primero, la cancelación recibe 409', async () => {
    const paymentId = await acceptedService();
    const release = await holdPayment(paymentId);

    const [confirm, cancel] = await race(
      () => simulate(paymentId, 'approved'),
      () => patchStatus('client-1', 'CANCELLED'),
      release,
    );

    expect(confirm.status).toBe(200);
    expect(cancel.status).toBe(409);
    expect(await service()).toMatchObject({
      status: 'ACTIVE',
      payment: { status: 'CONFIRMED' },
    });
  });

  it('un reintento que se cruza con la cancelación no reabre el pago', async () => {
    const paymentId = await acceptedService();
    await simulate(paymentId, 'rejected');
    const release = await holdPayment(paymentId);

    const [cancel, retry] = await race(
      () => patchStatus('client-1', 'CANCELLED'),
      () =>
        request(app)
          .post(`/payments/${paymentId}/retry`)
          .set(as('client-1'))
          .then((res) => res),
      release,
    );

    expect(cancel.status).toBe(200);
    expect(retry.status).toBe(409);
    expect(await service()).toMatchObject({
      status: 'CANCELLED',
      payment: { status: 'FAILED' },
    });
  });
});
