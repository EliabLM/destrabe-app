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
  'SmsSendLog',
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
import { settleSimulatedPayment } from '../../src/services/paymentSettlement';

type Agent = ReturnType<typeof request.agent>;

async function authenticateAs(
  phoneNumber: string,
  role: UserRole,
): Promise<Agent> {
  const agent = request.agent(createApp());
  await agent.post('/api/auth/phone-number/send-otp').send({ phoneNumber });
  const code = capturedSendOtps.at(-1)!.code;
  const verifyRes = await agent
    .post('/api/auth/phone-number/verify')
    .send({ acceptedTermsVersion: TERMS_VERSION, phoneNumber, code });
  expect(verifyRes.status).toBeLessThan(300);
  if (role !== UserRole.CLIENT) {
    await prisma.user.update({ where: { phoneNumber }, data: { role } });
  }
  return agent;
}

async function operatorWithProfile(phoneNumber: string) {
  const agent = await authenticateAs(phoneNumber, UserRole.OPERATOR);
  const user = await prisma.user.findUniqueOrThrow({ where: { phoneNumber } });
  const profile = await prisma.operatorProfile.create({
    data: {
      userId: user.id,
      truckType: 'Grua',
      licensePlate: 'ABC123',
      available: true,
    },
  });
  return { agent, profileId: profile.id };
}

const ORIGIN = { lat: 10.391049, lng: -75.479426 };
const DEST = { lat: 10.423456, lng: -75.548765 };
const PHOTO = 'https://example.com/foto.jpg';

async function createService(client: Agent) {
  const res = await client.post('/services').send({
    vehicleType: 'CAR',
    vehicleDescription: 'Chevrolet Spark',
    type: ServiceType.BREAKDOWN,
    originLat: ORIGIN.lat,
    originLng: ORIGIN.lng,
    destLat: DEST.lat,
    destLng: DEST.lng,
    description: 'Llanta pinchada',
    photoUrl: PHOTO,
  });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

const CLIENT_PHONE = '+573007000001';
const OPERATOR_PHONE = '+573007000002';
const OPERATOR_DIGITS = '3007000002';

async function acceptedService() {
  const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
  const operator = await operatorWithProfile(OPERATOR_PHONE);
  const serviceId = await createService(client);
  const quote = await operator.agent
    .post(`/services/${serviceId}/quotes`)
    .send({ amount: 200000, estimatedMinutes: 20 });
  expect(quote.status).toBe(201);
  const accept = await client
    .post(`/quotes/${quote.body.id}/accept`)
    .send({ expectedAmount: 200000 });
  expect(accept.status).toBe(200);
  const payment = await prisma.payment.findUniqueOrThrow({
    where: { serviceId },
  });
  return { client, operator, serviceId, paymentId: payment.id };
}

describe('#232 — el operador creado por OTP antes del pago', () => {
  it('el cliente no recibe su teléfono, su placa ni su nombre', async () => {
    const { client, serviceId } = await acceptedService();

    const user = await prisma.user.findUniqueOrThrow({
      where: { phoneNumber: OPERATOR_PHONE },
    });
    expect(user.name).toContain(OPERATOR_DIGITS);

    const detail = await client.get(`/services/${serviceId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.status).toBe(ServiceStatus.AWAITING_PAYMENT);
    expect(detail.body.operator).toEqual({
      id: expect.any(String),
      truckType: 'Grua',
      hasPhoto: false,
      photoVersion: null,
    });
    expect(JSON.stringify(detail.body)).not.toMatch(
      new RegExp(`${OPERATOR_DIGITS}|ABC123`),
    );
  });

  it('las cotizaciones del cliente no traen la placa', async () => {
    const { client, serviceId } = await acceptedService();

    const quotes = await client.get(`/services/${serviceId}/quotes`);
    expect(quotes.status).toBe(200);
    expect(quotes.body).toHaveLength(1);
    expect(quotes.body[0].operator.truckType).toBe('Grua');
    expect(JSON.stringify(quotes.body)).not.toContain('ABC123');
  });

  it('el operador asignado recibe la vista aproximada y los importes', async () => {
    const { operator, serviceId } = await acceptedService();

    const res = await operator.agent.get(`/services/${serviceId}`);
    expect(res.status).toBe(200);
    expect(res.body.originLat).toBe(10.391);
    expect(res.body.destLng).toBe(-75.549);
    expect(res.body.payment).toMatchObject({
      status: 'PENDING',
      amount: 200000,
      commission: 20000,
      operatorAmount: 180000,
    });
    for (const field of [
      'client',
      'clientProfileId',
      'photoUrl',
      'originAddress',
      'destAddress',
      'acceptedQuoteId',
      'assignedOperatorProfileId',
    ]) {
      expect(res.body).not.toHaveProperty(field);
    }
  });

  it('un servicio cancelado sin pagar tampoco muestra al cliente', async () => {
    const { client, operator, serviceId } = await acceptedService();
    const cancel = await client
      .patch(`/services/${serviceId}/status`)
      .send({ status: ServiceStatus.CANCELLED });
    expect(cancel.status).toBe(200);

    const res = await operator.agent.get(`/services/${serviceId}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe(ServiceStatus.CANCELLED);
    expect(res.body).not.toHaveProperty('photoUrl');
    expect(res.body.originLat).toBe(10.391);
  });
});

describe('#232 — con la reserva pagada', () => {
  it('el cliente recibe nombre, teléfono y placa del operador', async () => {
    const { client, serviceId, paymentId } = await acceptedService();
    await settleSimulatedPayment(paymentId, 'CONFIRMED');

    const detail = await client.get(`/services/${serviceId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.operator).toMatchObject({
      truckType: 'Grua',
      phoneNumber: OPERATOR_PHONE,
      licensePlate: 'ABC123',
    });
    expect(detail.body.operator.name).toEqual(expect.any(String));
  });

  it('el operador recibe el detalle completo, sin datos de ids del cliente', async () => {
    const { operator, serviceId, paymentId } = await acceptedService();
    await settleSimulatedPayment(paymentId, 'CONFIRMED');

    const res = await operator.agent.get(`/services/${serviceId}`);
    expect(res.status).toBe(200);
    expect(res.body.originLat).toBe(ORIGIN.lat);
    expect(res.body).not.toHaveProperty('photoUrl');
    expect(res.body.payment.status).toBe('CONFIRMED');
    expect(res.body).not.toHaveProperty('client');
    expect(res.body).not.toHaveProperty('clientProfileId');
  });
});
