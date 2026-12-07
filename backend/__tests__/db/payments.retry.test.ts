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
import { ServiceStatus, ServiceType, UserRole } from '@destrabe/shared';

/**
 * #81 — reintentar el pago o cancelar tras un rechazo (REQ-RP-001, REQ-RP-002),
 * contra Postgres: aprobar tras el reintento, cancelar y conflictos.
 */

process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://destrabe:destrabe@localhost:5432/destrabe_db';

// ─── Hoisted mocks ───────────────────────────────────────────────────────────

const { capturedSendOtps, sendOtpMock } = vi.hoisted(() => ({
  capturedSendOtps: [] as { phoneNumber: string; code: string }[],
  sendOtpMock: vi.fn(async (phoneNumber: string, code: string) => {
    capturedSendOtps.push({ phoneNumber, code });
  }),
}));
vi.mock('../../src/lib/plivo', () => ({ sendOtp: sendOtpMock }));

// ─── Prisma dedicado para limpieza/siembra ───────────────────────────────────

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
  'SmsSendLog', // DCC-05: límites de OTP por SMS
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

// ─── Helpers ─────────────────────────────────────────────────────────────────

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

/** Crea un service y lo acepta, devolviendo el Payment id. */
async function createAcceptedService(
  clientPhone: string,
  operatorPhone: string,
) {
  const client = await authenticateAs(clientPhone, UserRole.CLIENT);
  const operator = await authenticateOperatorWithProfile(operatorPhone);

  const createRes = await client.post('/services').send({
    type: ServiceType.BREAKDOWN,
    originLat: 4.65,
    originLng: -74.1,
  });
  expect(createRes.status).toBe(201);
  const serviceId = createRes.body.id as string;

  const quoteRes = await operator
    .post(`/services/${serviceId}/quotes`)
    .send({ amount: 50000 });
  expect(quoteRes.status).toBe(201);

  const acceptRes = await client
    .post(`/quotes/${quoteRes.body.id}/accept`)
    .send({ expectedAmount: 50000 });
  expect(acceptRes.status).toBe(200);

  // Get payment id
  const payment = await prisma.payment.findUnique({
    where: { serviceId },
  });
  expect(payment).not.toBeNull();
  expect(payment!.status).toBe('PENDING');

  return { client, operator, serviceId, paymentId: payment!.id, amount: 50000 };
}

const CLIENT_PHONE = '+573008100001';
const OPERATOR_PHONE = '+573008100002';
const CLIENT2_PHONE = '+573008100003';

const originalGateway = env.PAYMENT_GATEWAY;

beforeEach(() => {
  env.PAYMENT_GATEWAY = 'stub';
  setFeatureFlagStore(
    configFlagStore({
      pagoSimulado: { mode: 'all' },
      reintentoPago: { mode: 'all' },
    }),
  );
});

afterAll(() => {
  env.PAYMENT_GATEWAY = originalGateway;
  setFeatureFlagStore(configFlagStore({}));
});

async function rejectPayment(
  client: Awaited<ReturnType<typeof authenticateAs>>,
  paymentId: string,
) {
  const res = await client
    .post(`/payments/${paymentId}/simulate`)
    .send({ result: 'rejected' });
  expect(res.body.status).toBe('FAILED');
}

describe('reintentar un pago rechazado (#81)', () => {
  it('rechazo → retry → init → aprobar → el operador completa', async () => {
    const { client, operator, serviceId, paymentId } =
      await createAcceptedService(CLIENT_PHONE, OPERATOR_PHONE);
    await rejectPayment(client, paymentId);

    const retry = await client.post(`/payments/${paymentId}/retry`);
    expect(retry.status).toBe(200);
    expect(retry.body).toEqual({ id: paymentId, status: 'PENDING' });

    expect((await client.post(`/payments/${paymentId}/init`)).status).toBe(200);
    const approved = await client
      .post(`/payments/${paymentId}/simulate`)
      .send({ result: 'approved' });
    expect(approved.body.status).toBe('CONFIRMED');

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    expect(payment).toMatchObject({
      amount: 50000,
      commission: 5000,
      operatorAmount: 45000,
    });

    const done = await operator
      .patch(`/services/${serviceId}/status`)
      .send({ status: ServiceStatus.COMPLETED });
    expect(done.status).toBe(200);
  });

  it('no se reintenta un pago PENDING ni CONFIRMED (409)', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    const pending = await client.post(`/payments/${paymentId}/retry`);
    expect(pending.status).toBe(409);
    expect(pending.body.code).toBe('ALREADY_PROCESSED');

    await client
      .post(`/payments/${paymentId}/simulate`)
      .send({ result: 'approved' });
    expect((await client.post(`/payments/${paymentId}/retry`)).status).toBe(
      409,
    );
  });

  it('otro cliente → 404 y el pago sigue FAILED', async () => {
    const { client, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    await rejectPayment(client, paymentId);
    const other = await authenticateAs(CLIENT2_PHONE, UserRole.CLIENT);

    expect((await other.post(`/payments/${paymentId}/retry`)).status).toBe(404);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    expect(payment.status).toBe('FAILED');
  });
});

describe('estados cruzados tras cancelar (#81)', () => {
  const cancel = (
    agent: Awaited<ReturnType<typeof authenticateAs>>,
    serviceId: string,
  ) =>
    agent
      .patch(`/services/${serviceId}/status`)
      .send({ status: ServiceStatus.CANCELLED });

  it('cancelar y luego retry → 409 y el pago sigue FAILED', async () => {
    const { client, serviceId, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    await rejectPayment(client, paymentId);
    expect((await cancel(client, serviceId)).status).toBe(200);

    const res = await client.post(`/payments/${paymentId}/retry`);

    expect(res.status).toBe(409);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    expect(payment.status).toBe('FAILED');
  });

  it('cancelar con el pago PENDING lo pasa a FAILED y simulate → 409', async () => {
    const { client, serviceId, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    expect((await cancel(client, serviceId)).status).toBe(200);

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    expect(payment.status).toBe('FAILED');

    const res = await client
      .post(`/payments/${paymentId}/simulate`)
      .send({ result: 'approved' });
    expect(res.status).toBe(409);
  });
});

describe('cancelar un servicio ACTIVE tras un rechazo (#81)', () => {
  const cancel = (
    agent: Awaited<ReturnType<typeof authenticateAs>>,
    serviceId: string,
  ) =>
    agent
      .patch(`/services/${serviceId}/status`)
      .send({ status: ServiceStatus.CANCELLED });

  it('el dueño cancela', async () => {
    const { client, serviceId, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    await rejectPayment(client, paymentId);

    const res = await cancel(client, serviceId);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe(ServiceStatus.CANCELLED);
  });

  it('el operador asignado cancela', async () => {
    const { client, operator, serviceId, paymentId } =
      await createAcceptedService(CLIENT_PHONE, OPERATOR_PHONE);
    await rejectPayment(client, paymentId);

    const res = await cancel(operator, serviceId);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe(ServiceStatus.CANCELLED);
  });

  it('otro cliente → 404', async () => {
    const { client, serviceId, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    await rejectPayment(client, paymentId);
    const other = await authenticateAs(CLIENT2_PHONE, UserRole.CLIENT);

    expect((await cancel(other, serviceId)).status).toBe(404);
  });

  it('con el pago CONFIRMED → 409 y el servicio sigue ACTIVE', async () => {
    const { client, serviceId, paymentId } = await createAcceptedService(
      CLIENT_PHONE,
      OPERATOR_PHONE,
    );
    await client
      .post(`/payments/${paymentId}/simulate`)
      .send({ result: 'approved' });

    expect((await cancel(client, serviceId)).status).toBe(409);
    const service = await prisma.service.findUniqueOrThrow({
      where: { id: serviceId },
    });
    expect(service.status).toBe(ServiceStatus.ACTIVE);
  });
});
