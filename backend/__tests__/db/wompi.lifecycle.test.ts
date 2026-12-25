import { createHash } from 'node:crypto';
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
          return {
            user: { id, role: id.startsWith('op-') ? 'OPERATOR' : 'CLIENT' },
          };
        },
      ),
    },
  },
  authHandler: vi.fn((_req, _res, next) => next()),
}));

const WOMPI = {
  PAYMENT_GATEWAY: 'wompi' as const,
  WOMPI_PUBLIC_KEY: 'pub_test_llave-publica',
  WOMPI_INTEGRITY_SECRET: 'test_integrity_secreto',
  WOMPI_EVENTS_SECRET: 'test_events_secreto',
  WOMPI_PRIVATE_KEY: 'prv_test_llave-privada',
};
const original = {
  PAYMENT_GATEWAY: env.PAYMENT_GATEWAY,
  WOMPI_PUBLIC_KEY: env.WOMPI_PUBLIC_KEY,
  WOMPI_INTEGRITY_SECRET: env.WOMPI_INTEGRITY_SECRET,
  WOMPI_EVENTS_SECRET: env.WOMPI_EVENTS_SECRET,
  WOMPI_PRIVATE_KEY: env.WOMPI_PRIVATE_KEY,
  PAYMENT_COMMISSION_RATE: env.PAYMENT_COMMISSION_RATE,
};

const app = createApp();
const sha256 = (text: string) =>
  createHash('sha256').update(text).digest('hex');
const as = (id: string) => ({ Authorization: `Bearer ${id}` });

beforeEach(async () => {
  await resetDb();
  Object.assign(env, WOMPI, { PAYMENT_COMMISSION_RATE: 10 });
  setFeatureFlagStore(configFlagStore({ pagoSimulado: { mode: 'all' } }));
});

afterEach(() => {
  Object.assign(env, original);
  setFeatureFlagStore(configFlagStore({}));
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

async function acceptedService() {
  await prisma.user.createMany({
    data: [
      { id: 'client-1', phoneNumber: '+573000000701' },
      { id: 'op-a', phoneNumber: '+573000000702', role: 'OPERATOR' },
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
      id: 'quote-a',
      serviceId: 'svc-1',
      operatorProfileId: 'op-profile-a',
      amount: 200000,
    },
  });
  const accepted = await request(app)
    .post('/quotes/quote-a/accept')
    .set(as('client-1'))
    .send({ expectedAmount: 200000 });
  expect(accepted.status).toBe(200);
  return prisma.payment.findUniqueOrThrow({ where: { serviceId: 'svc-1' } });
}

const init = (paymentId: string) =>
  request(app).post(`/payments/${paymentId}/init`).set(as('client-1'));

async function checkout(paymentId: string) {
  const res = await init(paymentId);
  expect(res.status).toBe(200);
  return new URL(res.body.redirectUrl);
}

function event(
  transaction: Record<string, unknown>,
  secret = WOMPI.WOMPI_EVENTS_SECRET,
) {
  const timestamp = 1766761800;
  const tx = {
    id: 'wompi-tx-1',
    amount_in_cents: 2000000,
    currency: 'COP',
    status: 'APPROVED',
    ...transaction,
  };
  const checksum = sha256(
    `${tx.id}${tx.status}${tx.amount_in_cents}${timestamp}${secret}`,
  ).toUpperCase();
  return {
    event: 'transaction.updated',
    data: { transaction: tx },
    environment: 'test',
    signature: {
      properties: [
        'transaction.id',
        'transaction.status',
        'transaction.amount_in_cents',
      ],
      checksum,
    },
    timestamp,
    sent_at: '2026-12-26T15:10:00.000Z',
  };
}

const notify = (body: unknown) =>
  request(app).post('/payments/webhook').send(body);

const service = () =>
  prisma.service.findUniqueOrThrow({
    where: { id: 'svc-1' },
    include: { payment: true },
  });

describe('pagar la reserva con el checkout de Wompi (#236)', () => {
  it('iniciar devuelve la dirección del checkout firmada con la hora límite', async () => {
    const payment = await acceptedService();

    const res = await init(payment.id);

    expect(res.status).toBe(200);
    expect(res.body.simulated).toBeUndefined();
    const url = new URL(res.body.redirectUrl);
    const expiration = payment.dueAt!.toISOString();
    expect(Object.fromEntries(url.searchParams)).toEqual({
      'public-key': WOMPI.WOMPI_PUBLIC_KEY,
      currency: 'COP',
      'amount-in-cents': '2000000',
      reference: res.body.reference,
      'expiration-time': expiration,
      'signature:integrity': sha256(
        `${res.body.reference}2000000COP${expiration}${WOMPI.WOMPI_INTEGRITY_SECRET}`,
      ),
      'redirect-url': `${env.BETTER_AUTH_URL.replace(/\/+$/, '')}/payments/return/${res.body.reference}`,
    });
  });

  it('un aprobado con firma válida activa el servicio', async () => {
    const payment = await acceptedService();
    const reference = (await checkout(payment.id)).searchParams.get(
      'reference',
    );

    const res = await notify(event({ reference }));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'APPROVED' });
    expect(await service()).toMatchObject({
      status: 'ACTIVE',
      payment: { status: 'CONFIRMED' },
    });
  });

  it('un rechazo deja reintentar con otra referencia', async () => {
    const payment = await acceptedService();
    const first = (await checkout(payment.id)).searchParams.get('reference');

    const declined = await notify(
      event({ reference: first, status: 'DECLINED' }),
    );
    expect(declined.body).toEqual({ status: 'DECLINED' });
    expect((await service()).payment!.status).toBe('FAILED');

    const retried = await request(app)
      .post(`/payments/${payment.id}/retry`)
      .set(as('client-1'));
    expect(retried.status).toBe(200);
    const second = (await checkout(payment.id)).searchParams.get('reference');
    expect(second).not.toBe(first);

    const approved = await notify(
      event({ reference: second, id: 'wompi-tx-2' }),
    );
    expect(approved.body).toEqual({ status: 'APPROVED' });
    expect((await service()).status).toBe('ACTIVE');
  });

  it('una firma inválida responde 401 y nada cambia', async () => {
    const payment = await acceptedService();
    const reference = (await checkout(payment.id)).searchParams.get(
      'reference',
    );

    const res = await notify(event({ reference }, 'test_events_otro'));

    expect(res.status).toBe(401);
    expect(await service()).toMatchObject({
      status: 'AWAITING_PAYMENT',
      payment: { status: 'PENDING' },
    });
  });

  it('una transacción ya usada no confirma otro intento', async () => {
    const payment = await acceptedService();
    const first = (await checkout(payment.id)).searchParams.get('reference');
    await notify(event({ reference: first, status: 'DECLINED' }));
    await request(app)
      .post(`/payments/${payment.id}/retry`)
      .set(as('client-1'));
    const second = (await checkout(payment.id)).searchParams.get('reference');

    const res = await notify(event({ reference: second }));

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('TRANSACTION_REUSED');
    expect(await service()).toMatchObject({
      status: 'AWAITING_PAYMENT',
      payment: { status: 'PENDING' },
    });
  });

  it('simular un pago responde 404', async () => {
    const payment = await acceptedService();

    const res = await request(app)
      .post(`/payments/${payment.id}/simulate`)
      .set(as('client-1'))
      .send({ result: 'approved' });

    expect(res.status).toBe(404);
    expect((await service()).status).toBe('AWAITING_PAYMENT');
  });
});
