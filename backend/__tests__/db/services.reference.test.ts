import { TERMS_VERSION } from '@destrabe/shared';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import request from 'supertest';
import { ServiceStatus, ServiceType, UserRole } from '@destrabe/shared';
import { createApp } from '../../src/app';
import {
  configFlagStore,
  setFeatureFlagStore,
} from '../../src/lib/featureFlags';
import { deleteAccount } from '../../src/services/accountDeletion';
import { settleSimulatedPayment } from '../../src/services/paymentSettlement';
import { prisma, resetDb } from './helpers';

const { otps, sendOtpMock } = vi.hoisted(() => ({
  otps: [] as { phoneNumber: string; code: string }[],
  sendOtpMock: vi.fn(async (phoneNumber: string, code: string) => {
    otps.push({ phoneNumber, code });
  }),
}));
vi.mock('../../src/lib/plivo', () => ({ sendOtp: sendOtpMock }));

beforeAll(async () => {
  await prisma.$connect();
});
beforeEach(async () => {
  setFeatureFlagStore(configFlagStore({ serviciosOperador: { mode: 'all' } }));
  await resetDb();
  await prisma.$executeRawUnsafe('TRUNCATE "SmsSendLog" CASCADE;');
  otps.length = 0;
});
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

type Agent = ReturnType<typeof request.agent>;

async function signIn(phoneNumber: string, role: UserRole): Promise<Agent> {
  const agent = request.agent(createApp());
  await agent.post('/api/auth/phone-number/send-otp').send({ phoneNumber });
  const code = otps.at(-1)!.code;
  const res = await agent
    .post('/api/auth/phone-number/verify')
    .send({ acceptedTermsVersion: TERMS_VERSION, phoneNumber, code });
  expect(res.status).toBeLessThan(300);
  if (role !== UserRole.CLIENT) {
    await prisma.user.update({ where: { phoneNumber }, data: { role } });
  }
  return agent;
}

async function operator(phoneNumber: string) {
  const agent = await signIn(phoneNumber, UserRole.OPERATOR);
  const user = await prisma.user.findUniqueOrThrow({ where: { phoneNumber } });
  await prisma.operatorProfile.create({
    data: {
      userId: user.id,
      truckType: 'Grua',
      licensePlate: 'ABC123',
      available: true,
    },
  });
  return agent;
}

const ORIGIN = { lat: 10.391049, lng: -75.479426 };
const ORIGIN_REF = 'Frente a la bomba Terpel';
const DEST_REF = 'Taller Los Hermanos';
const CLIENT = '+573007000001';
const OPERATOR_A = '+573007000002';
const OPERATOR_B = '+573007000003';

const REFERENCES = ['originReference', 'destReference'];

function expectHidden(body: Record<string, unknown>) {
  for (const field of REFERENCES) expect(body).not.toHaveProperty(field);
}

async function createService(client: Agent, extra = {}) {
  const res = await client.post('/services').send({
    vehicleType: 'CAR',
    vehicleDescription: 'Chevrolet Spark',
    type: ServiceType.BREAKDOWN,
    originLat: ORIGIN.lat,
    originLng: ORIGIN.lng,
    destLat: 10.423456,
    destLng: -75.548765,
    originReference: ORIGIN_REF,
    destReference: DEST_REF,
    ...extra,
  });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

async function accepted(client: Agent, a: Agent, serviceId: string) {
  const quote = await a
    .post(`/services/${serviceId}/quotes`)
    .send({ amount: 50000, estimatedMinutes: 20 });
  expect(quote.status).toBe(201);
  const accept = await client
    .post(`/quotes/${quote.body.id}/accept`)
    .send({ expectedAmount: 50000 });
  expect(accept.status).toBe(200);
}

describe('REQ-PR-001: la API guarda las referencias', () => {
  it('el cliente las lee en el detalle', async () => {
    const client = await signIn(CLIENT, UserRole.CLIENT);
    const id = await createService(client);

    const detail = await client.get(`/services/${id}`);

    expect(detail.body.originReference).toBe(ORIGIN_REF);
    expect(detail.body.destReference).toBe(DEST_REF);
  });

  it('sin referencias el servicio se crea y quedan en null', async () => {
    const client = await signIn(CLIENT, UserRole.CLIENT);
    const id = await createService(client, {
      originReference: undefined,
      destReference: '  ',
    });

    const row = await prisma.service.findUniqueOrThrow({ where: { id } });

    expect(row.originReference).toBeNull();
    expect(row.destReference).toBeNull();
  });

  it('con más de 80 caracteres responde 400 y no crea el servicio', async () => {
    const client = await signIn(CLIENT, UserRole.CLIENT);

    const res = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: ORIGIN.lat,
      originLng: ORIGIN.lng,
      destLat: 10.42,
      destLng: -75.54,
      originReference: 'a'.repeat(81),
    });

    expect(res.status).toBe(400);
    expect(await prisma.service.count()).toBe(0);
  });
});

describe('REQ-PR-002: el operador las ve solo con la reserva pagada', () => {
  it('no las recibe en la vista previa ni en cercanos (PENDING y QUOTED)', async () => {
    const client = await signIn(CLIENT, UserRole.CLIENT);
    const a = await operator(OPERATOR_A);
    const b = await operator(OPERATOR_B);
    const id = await createService(client);

    const pending = await b.get(`/services/${id}`);
    expect(pending.status).toBe(200);
    expectHidden(pending.body);

    await a
      .post(`/services/${id}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });
    const quoted = await b.get(`/services/${id}`);
    expect(quoted.body.status).toBe(ServiceStatus.QUOTED);
    expectHidden(quoted.body);

    const nearby = await b
      .get('/services/nearby')
      .query({ lat: ORIGIN.lat, lng: ORIGIN.lng, radiusKm: 5 });
    expect(nearby.body).toHaveLength(1);
    expectHidden(nearby.body[0]);
  });

  it('el asignado no las recibe con el servicio por confirmar', async () => {
    const client = await signIn(CLIENT, UserRole.CLIENT);
    const a = await operator(OPERATOR_A);
    const id = await createService(client);
    await accepted(client, a, id);

    const res = await a.get(`/services/${id}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe(ServiceStatus.AWAITING_PAYMENT);
    expectHidden(res.body);
  });

  it('el asignado las recibe con la reserva pagada y el servicio activo', async () => {
    const client = await signIn(CLIENT, UserRole.CLIENT);
    const a = await operator(OPERATOR_A);
    const id = await createService(client);
    await accepted(client, a, id);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { serviceId: id },
    });
    await settleSimulatedPayment(payment.id, 'CONFIRMED');

    const res = await a.get(`/services/${id}`);

    expect(res.body.status).toBe(ServiceStatus.ACTIVE);
    expect(res.body.originReference).toBe(ORIGIN_REF);
    expect(res.body.destReference).toBe(DEST_REF);
  });

  it('el asignado las sigue viendo con el servicio completado', async () => {
    const client = await signIn(CLIENT, UserRole.CLIENT);
    const a = await operator(OPERATOR_A);
    const id = await createService(client);
    await accepted(client, a, id);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { serviceId: id },
    });
    await settleSimulatedPayment(payment.id, 'CONFIRMED');
    await a.patch(`/services/${id}/status`).send({ status: 'COMPLETED' });

    const res = await a.get(`/services/${id}`);

    expect(res.body.status).toBe(ServiceStatus.COMPLETED);
    expect(res.body.originReference).toBe(ORIGIN_REF);
  });

  it('el asignado no las recibe con el servicio cancelado', async () => {
    const client = await signIn(CLIENT, UserRole.CLIENT);
    const a = await operator(OPERATOR_A);
    const id = await createService(client);
    await accepted(client, a, id);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { serviceId: id },
    });
    await settleSimulatedPayment(payment.id, 'CONFIRMED');
    await prisma.service.update({
      where: { id },
      data: {
        status: ServiceStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelledBy: UserRole.CLIENT,
      },
    });

    const res = await a.get(`/services/${id}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe(ServiceStatus.CANCELLED);
    expectHidden(res.body);
  });

  it('la lista del operador no las trae', async () => {
    const client = await signIn(CLIENT, UserRole.CLIENT);
    const a = await operator(OPERATOR_A);
    const id = await createService(client);
    await accepted(client, a, id);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { serviceId: id },
    });
    await settleSimulatedPayment(payment.id, 'CONFIRMED');

    const list = await a.get('/api/operator/services');

    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);
    expectHidden(list.body.items[0]);
  });
});

describe('REQ-PR-003: se borran con la cuenta', () => {
  it('eliminar la cuenta deja las referencias en null', async () => {
    const user = await prisma.user.create({
      data: { phoneNumber: '+573007000009', phoneNumberVerified: true },
    });
    const profile = await prisma.clientProfile.create({
      data: { userId: user.id },
    });
    const service = await prisma.service.create({
      data: {
        clientProfileId: profile.id,
        type: 'BREAKDOWN',
        status: 'COMPLETED',
        originLat: ORIGIN.lat,
        originLng: ORIGIN.lng,
        originReference: ORIGIN_REF,
        destReference: DEST_REF,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    await deleteAccount(user.id);

    const after = await prisma.service.findUniqueOrThrow({
      where: { id: service.id },
    });
    expect(after.originReference).toBeNull();
    expect(after.destReference).toBeNull();
  });
});
