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
import {
  ServiceStatus,
  ServiceType,
  UserRole,
  listOperatorServicesResponseSchema,
} from '@destrabe/shared';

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
  setFeatureFlagStore(configFlagStore({ serviciosOperador: { mode: 'all' } }));
  await truncateAll();
  capturedSendOtps.length = 0;
  sendOtpMock.mockClear();
});

afterAll(async () => {
  setFeatureFlagStore(configFlagStore({}));
  await truncateAll();
  await prisma.$disconnect();
});

import { createApp } from '../../src/app';
import {
  configFlagStore,
  setFeatureFlagStore,
} from '../../src/lib/featureFlags';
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
const VEHICLE = { vehicleType: 'CAR', vehicleDescription: 'Chevrolet Spark' };
const body = (extra: object = {}) => ({
  type: ServiceType.BREAKDOWN,
  originLat: ORIGIN.lat,
  originLng: ORIGIN.lng,
  destLat: DEST.lat,
  destLng: DEST.lng,
  ...VEHICLE,
  ...extra,
});

const CLIENT_PHONE = '+573009880001';
const OPERATOR_PHONE = '+573009880002';

describe('POST /services — vehículo', () => {
  it('400 sin tipo, sin marca y línea, con solo espacios o con un tipo inválido', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    for (const extra of [
      { vehicleType: undefined },
      { vehicleDescription: undefined },
      { vehicleDescription: '   ' },
      { vehicleDescription: 'a'.repeat(61) },
      { vehicleType: 'BOAT' },
    ]) {
      const res = await client.post('/services').send(body(extra));
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }
    expect(await prisma.service.count()).toBe(0);
  });

  it('guarda el tipo y la marca y línea recortada', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const res = await client.post('/services').send(
      body({
        vehicleType: 'MOTORCYCLE',
        vehicleDescription: ' Yamaha NMAX ',
      }),
    );
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      vehicleType: 'MOTORCYCLE',
      vehicleDescription: 'Yamaha NMAX',
    });
    const row = await prisma.service.findUniqueOrThrow({
      where: { id: res.body.id },
    });
    expect(row.vehicleType).toBe('MOTORCYCLE');
    expect(row.vehicleDescription).toBe('Yamaha NMAX');
  });
});

describe('vehículo en lo que ve cada rol', () => {
  async function seeded() {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const created = await client.post('/services').send(body());
    expect(created.status).toBe(201);
    const operator = await operatorWithProfile(OPERATOR_PHONE);
    return { client, operator, serviceId: created.body.id as string };
  }

  it('el cliente lo ve en su lista y en el detalle; las anteriores traen null', async () => {
    const { client, serviceId } = await seeded();
    const profile = await prisma.clientProfile.findFirstOrThrow();
    await prisma.service.create({
      data: {
        clientProfileId: profile.id,
        type: ServiceType.BREAKDOWN,
        originLat: ORIGIN.lat,
        originLng: ORIGIN.lng,
        expiresAt: new Date(Date.now() - 1000),
        createdAt: new Date(Date.now() - 60_000),
      },
    });

    const list = await client.get('/services');
    expect(list.status).toBe(200);
    expect(list.body.items[0]).toMatchObject(VEHICLE);
    expect(list.body.items[1]).toMatchObject({
      vehicleType: null,
      vehicleDescription: null,
    });
    const detail = await client.get(`/services/${serviceId}`);
    expect(detail.body).toMatchObject(VEHICLE);
  });

  it('el operador lo ve en cercanos y en el detalle abierto', async () => {
    const { operator, serviceId } = await seeded();
    const nearby = await operator.agent
      .get('/services/nearby')
      .query({ lat: ORIGIN.lat, lng: ORIGIN.lng });
    expect(nearby.status).toBe(200);
    expect(nearby.body).toHaveLength(1);
    expect(nearby.body[0]).toMatchObject(VEHICLE);
    const detail = await operator.agent.get(`/services/${serviceId}`);
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject(VEHICLE);
  });

  it('el operador asignado lo ve antes y después del pago, en el detalle y en su lista', async () => {
    const { client, operator, serviceId } = await seeded();
    const quote = await operator.agent
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });
    expect(quote.status).toBe(201);
    const accept = await client
      .post(`/quotes/${quote.body.id}/accept`)
      .send({ expectedAmount: 50000 });
    expect(accept.status).toBe(200);

    const unpaid = await operator.agent.get(`/services/${serviceId}`);
    expect(unpaid.body.status).toBe(ServiceStatus.AWAITING_PAYMENT);
    expect(unpaid.body).toMatchObject(VEHICLE);
    const unpaidList = await operator.agent.get('/api/operator/services');
    expect(unpaidList.body.items[0]).toMatchObject(VEHICLE);

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { serviceId },
    });
    await settleSimulatedPayment(payment.id, 'CONFIRMED');
    const paid = await operator.agent.get(`/services/${serviceId}`);
    expect(paid.body.status).toBe(ServiceStatus.ACTIVE);
    expect(paid.body).toMatchObject(VEHICLE);
    const list = await operator.agent.get('/api/operator/services');
    expect(
      listOperatorServicesResponseSchema.safeParse(list.body).success,
    ).toBe(true);
    expect(list.body.items[0]).toMatchObject(VEHICLE);
  });
});
