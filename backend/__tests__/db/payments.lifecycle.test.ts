import { TERMS_VERSION } from '@destrabe/shared';
import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  beforeEach,
  afterAll,
} from 'vitest';
import request from 'supertest';
import { createPrismaClient } from '../../src/lib/prisma';
import { paymentNotice } from './helpers';
import { ServiceStatus, ServiceType, UserRole } from '@destrabe/shared';

process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://destrabe:destrabe@localhost:5432/destrabe_db';

const { capturedSendOtps, sendOtpMock } = vi.hoisted(() => ({
  capturedSendOtps: [] as { phoneNumber: string; code: string }[],
  sendOtpMock: vi.fn(async (phoneNumber: string, code: string) => {
    capturedSendOtps.push({ phoneNumber, code });
  }),
}));
vi.mock('../../src/lib/plivo', () => ({ sendOtp: sendOtpMock }));

const prisma = createPrismaClient();

const TABLES = [
  'Review',
  'Payment',
  'Message',
  'Quote',
  'Service',
  'OperatorProfile',
  'ClientProfile',
  'Verification',
  'Account',
  'Session',
  'User',
  'SmsSendLog',
] as const;

async function truncateAll() {
  const list = TABLES.map((t) => `"${t}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} CASCADE;`);
}

beforeAll(async () => {
  await prisma.$connect();
  await truncateAll();
});

beforeEach(async () => {
  await truncateAll();
  capturedSendOtps.length = 0;
  sendOtpMock.mockClear();
});

afterAll(async () => {
  await truncateAll();
  await prisma.$disconnect();
});

import { createApp } from '../../src/app';
import { env } from '../../src/lib/env';
import {
  configFlagStore,
  setFeatureFlagStore,
} from '../../src/lib/featureFlags';

async function authenticateAs(
  phoneNumber: string,
  role: UserRole = UserRole.CLIENT,
) {
  const agent = request.agent(createApp());
  await agent.post('/api/auth/phone-number/send-otp').send({ phoneNumber });
  const code = capturedSendOtps.at(-1)!.code;
  const verifyRes = await agent
    .post('/api/auth/phone-number/verify')
    .send({ acceptedTermsVersion: TERMS_VERSION, phoneNumber, code });
  expect(verifyRes.status).toBeLessThan(300);

  if (role !== UserRole.CLIENT) {
    await prisma.user.update({
      where: { phoneNumber },
      data: { role },
    });
  }
  return agent;
}

async function authenticateOperatorWithProfile(phone: string) {
  const agent = await authenticateAs(phone, UserRole.OPERATOR);
  const user = await prisma.user.findUnique({ where: { phoneNumber: phone } });
  await prisma.operatorProfile.create({
    data: {
      userId: user!.id,
      truckType: 'Grua mediana',
      licensePlate: 'ABC123',
      available: true,
    },
  });
  return agent;
}

async function createAcceptedService(
  clientPhone: string,
  operatorPhone: string,
) {
  const client = await authenticateAs(clientPhone, UserRole.CLIENT);
  const operator = await authenticateOperatorWithProfile(operatorPhone);

  const createRes = await client.post('/services').send({
    vehicleType: 'CAR',
    vehicleDescription: 'Chevrolet Spark',
    type: ServiceType.BREAKDOWN,
    originLat: 4.65,
    originLng: -74.1,
    destLat: 4.7,
    destLng: -74.05,
  });
  expect(createRes.status).toBe(201);
  const serviceId = createRes.body.id as string;

  const quoteRes = await operator
    .post(`/services/${serviceId}/quotes`)
    .send({ amount: 50000, estimatedMinutes: 20 });
  expect(quoteRes.status).toBe(201);

  const acceptRes = await client
    .post(`/quotes/${quoteRes.body.id}/accept`)
    .send({ expectedAmount: 50000 });
  expect(acceptRes.status).toBe(200);

  const payment = await prisma.payment.findUnique({
    where: { serviceId },
  });
  expect(payment).not.toBeNull();
  expect(payment!.status).toBe('PENDING');

  return { client, operator, serviceId, paymentId: payment!.id, amount: 50000 };
}

const CLIENT_PHONE = '+573005000001';
const OPERATOR_PHONE = '+573005000002';
const CLIENT2_PHONE = '+573005000003';
const WEBHOOK_URL = '/payments/webhook';

describe('POST /payments/:id/init (REQ-001)', () => {
  it('CLIENT dueño inicia pago PENDING → 200 + gatewayData', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );

    const res = await client.post(`/payments/${paymentId}/init`);

    expect(res.status).toBe(200);
    expect(res.body.gatewayPaymentId).toMatch(/^stub-/);
    expect(res.body.simulated).toBe(true);
    expect(res.body).not.toHaveProperty('redirectUrl');

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });
    expect(payment!.commission).toBe(5000);
    expect(payment!.operatorAmount).toBe(45000);
    expect(payment!.mpPaymentId).toBeNull();
  });

  it('init y webhook no recalculan la comisión guardada (DCC-08)', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    await prisma.payment.update({
      where: { id: paymentId },
      data: { commission: 7500, operatorAmount: 42500 },
    });

    expect((await client.post(`/payments/${paymentId}/init`)).status).toBe(200);
    await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'test-webhook-token')
      .send(await paymentNotice(paymentId));

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    expect(payment).toMatchObject({
      status: 'CONFIRMED',
      amount: 50000,
      commission: 7500,
      operatorAmount: 42500,
    });
  });

  it('CLIENT ajeno → 403', async () => {
    const { paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    const client2 = await authenticateAs(CLIENT2_PHONE, UserRole.CLIENT);

    const res = await client2.post(`/payments/${paymentId}/init`);

    expect(res.status).toBe(403);
  });

  it('Payment ya CONFIRMED → 409 ALREADY_PROCESSED', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );

    await client.post(`/payments/${paymentId}/init`);
    await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'test-webhook-token')
      .send(await paymentNotice(paymentId));

    const res = await client.post(`/payments/${paymentId}/init`);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ALREADY_PROCESSED');
  });

  it('Payment inexistente → 404', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);

    const res = await client.post('/payments/nonexistent-id/init');

    expect(res.status).toBe(404);
  });

  it('401 sin autenticación', async () => {
    const res = await request(createApp()).post('/payments/some-id/init');
    expect(res.status).toBe(401);
  });
});

describe('POST /payments/webhook (REQ-002/004)', () => {
  it('webhook CONFIRMED sobre PENDING → intento APPROVED con la comisión guardada', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    await client.post(`/payments/${paymentId}/init`);

    const res = await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'test-webhook-token')
      .send(await paymentNotice(paymentId));

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('APPROVED');

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });
    expect(payment!.status).toBe('CONFIRMED');
    expect(payment!.commission).toBe(5000);
    expect(payment!.operatorAmount).toBe(45000);
  });

  it('webhook duplicado → idempotente (200 sin mutar)', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    await client.post(`/payments/${paymentId}/init`);

    await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'test-webhook-token')
      .send(await paymentNotice(paymentId));

    const res2 = await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'test-webhook-token')
      .send(await paymentNotice(paymentId));

    expect(res2.status).toBe(200);
    expect(res2.body.status).toBe('APPROVED');

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });
    expect(payment!.status).toBe('CONFIRMED');
  });

  it('Payment inexistente → 404', async () => {
    const res = await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'test-webhook-token')
      .send({
        reference: 'no-existe',
        transactionId: 'tx-1',
        amount: 5000,
        currency: 'COP',
        status: 'CONFIRMED',
      });

    expect(res.status).toBe(404);
  });

  it('payload inválido → 400', async () => {
    const res = await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'test-webhook-token')
      .send({ status: 'CONFIRMED' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('X-Webhook-Token faltante → 401', async () => {
    const res = await request(createApp()).post(WEBHOOK_URL).send({
      reference: 'some-id',
      transactionId: 'tx-1',
      amount: 5000,
      currency: 'COP',
      status: 'CONFIRMED',
    });

    expect(res.status).toBe(401);
  });

  it('X-Webhook-Token inválido → 401', async () => {
    const res = await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'wrong-token')
      .send({
        reference: 'some-id',
        transactionId: 'tx-1',
        amount: 5000,
        currency: 'COP',
        status: 'CONFIRMED',
      });

    expect(res.status).toBe(401);
  });

  it('PENDING → FAILED vía webhook', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    await client.post(`/payments/${paymentId}/init`);

    const res = await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'test-webhook-token')
      .send(await paymentNotice(paymentId, 'FAILED'));

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('DECLINED');

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });
    expect(payment!.status).toBe('FAILED');
  });

  it('una aprobación después del rechazo no reabre el pago (#234)', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    await client.post(`/payments/${paymentId}/init`);

    await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'test-webhook-token')
      .send(await paymentNotice(paymentId, 'FAILED'));

    const res = await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'test-webhook-token')
      .send(await paymentNotice(paymentId));

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('REFUND_PENDING');
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    expect(payment.status).toBe('FAILED');
  });
});

describe('PATCH /services/:id/status — payment guard (service-lifecycle REQ-005)', () => {
  it('ACTIVE→COMPLETED con Payment CONFIRMED → 200', async () => {
    const { client, operator, serviceId, paymentId } =
      await createAcceptedService(CLIENT_PHONE, OPERATOR_PHONE);

    await client.post(`/payments/${paymentId}/init`);
    await request(createApp())
      .post(WEBHOOK_URL)
      .set('x-webhook-token', 'test-webhook-token')
      .send(await paymentNotice(paymentId));

    const res = await operator
      .patch(`/services/${serviceId}/status`)
      .send({ status: ServiceStatus.COMPLETED });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe(ServiceStatus.COMPLETED);
  });

  it('por confirmar con Payment PENDING no se completa → 409 (#231)', async () => {
    const { operator, serviceId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );

    const res = await operator
      .patch(`/services/${serviceId}/status`)
      .send({ status: ServiceStatus.COMPLETED });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
    expect(
      (await prisma.service.findUniqueOrThrow({ where: { id: serviceId } }))
        .status,
    ).toBe(ServiceStatus.AWAITING_PAYMENT);
  });

  it('CLIENT cancela PENDING sin payment guard (no afectado)', async () => {
    const clientAgent = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const createRes = await clientAgent.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: 4.65,
      originLng: -74.1,
      destLat: 4.7,
      destLng: -74.05,
    });
    const freshServiceId = createRes.body.id;

    const res = await clientAgent
      .patch(`/services/${freshServiceId}/status`)
      .send({ status: ServiceStatus.CANCELLED });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe(ServiceStatus.CANCELLED);
  });
});

describe('GET /services/:id — pago en el detalle (#16)', () => {
  it('dueño y operador asignado ven el pago; otro cliente 404', async () => {
    const { client, operator, serviceId, paymentId } =
      await createAcceptedService(CLIENT_PHONE, OPERATOR_PHONE);
    const expected = {
      id: paymentId,
      status: 'PENDING',
      amount: 50000,
      commission: 5000,
      operatorAmount: 45000,
      dueAt: expect.any(String),
    };

    const owner = await client.get(`/services/${serviceId}`);
    expect(owner.status).toBe(200);
    expect(owner.body.payment).toEqual(expected);

    const assigned = await operator.get(`/services/${serviceId}`);
    expect(assigned.status).toBe(200);
    expect(assigned.body.payment).toEqual(expected);

    const client2 = await authenticateAs(CLIENT2_PHONE, UserRole.CLIENT);
    expect((await client2.get(`/services/${serviceId}`)).status).toBe(404);
  });
});

describe('POST /payments/:id/simulate (#16)', () => {
  const originalGateway = env.PAYMENT_GATEWAY;

  beforeEach(() => {
    env.PAYMENT_GATEWAY = 'stub';
    setFeatureFlagStore(
      configFlagStore({
        pagoSimulado: {
          mode: 'allowlist',
          users: [CLIENT_PHONE, CLIENT2_PHONE],
        },
      }),
    );
  });

  afterAll(() => {
    env.PAYMENT_GATEWAY = originalGateway;
    setFeatureFlagStore(configFlagStore({}));
  });

  it('el dueño aprueba → CONFIRMED y el operador asignado completa', async () => {
    const { client, operator, serviceId, paymentId } =
      await createAcceptedService(CLIENT_PHONE, OPERATOR_PHONE);

    const res = await client
      .post(`/payments/${paymentId}/simulate`)
      .send({ result: 'approved' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: paymentId, status: 'CONFIRMED' });

    const detail = await client.get(`/services/${serviceId}`);
    expect(detail.body.payment.status).toBe('CONFIRMED');

    const done = await operator
      .patch(`/services/${serviceId}/status`)
      .send({ status: ServiceStatus.COMPLETED });
    expect(done.status).toBe(200);
    expect(done.body.status).toBe(ServiceStatus.COMPLETED);
  });

  it('rechazo → FAILED, el servicio sigue por confirmar y no se puede completar', async () => {
    const { client, operator, serviceId, paymentId } =
      await createAcceptedService(CLIENT_PHONE, OPERATOR_PHONE);

    const res = await client
      .post(`/payments/${paymentId}/simulate`)
      .send({ result: 'rejected' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('FAILED');

    const service = await prisma.service.findUniqueOrThrow({
      where: { id: serviceId },
    });
    expect(service.status).toBe(ServiceStatus.AWAITING_PAYMENT);

    const done = await operator
      .patch(`/services/${serviceId}/status`)
      .send({ status: ServiceStatus.COMPLETED });
    expect(done.status).toBe(409);
    expect(done.body.code).toBe('INVALID_TRANSITION');
  });

  it('otro cliente → 404 y el pago sigue PENDING', async () => {
    const { paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    const client2 = await authenticateAs(CLIENT2_PHONE, UserRole.CLIENT);

    const res = await client2
      .post(`/payments/${paymentId}/simulate`)
      .send({ result: 'approved' });

    expect(res.status).toBe(404);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    expect(payment.status).toBe('PENDING');
  });

  it('flag apagado → 404', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    setFeatureFlagStore(configFlagStore({}));

    const res = await client
      .post(`/payments/${paymentId}/simulate`)
      .send({ result: 'approved' });

    expect(res.status).toBe(404);
  });

  it('otra pasarela → 404', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    env.PAYMENT_GATEWAY = 'otra' as typeof env.PAYMENT_GATEWAY;

    const res = await client
      .post(`/payments/${paymentId}/simulate`)
      .send({ result: 'approved' });

    expect(res.status).toBe(404);
  });

  it('pago ya confirmado → 409 ALREADY_PROCESSED', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    await client
      .post(`/payments/${paymentId}/simulate`)
      .send({ result: 'approved' });

    const res = await client
      .post(`/payments/${paymentId}/simulate`)
      .send({ result: 'rejected' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ALREADY_PROCESSED');
  });
});
