import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TERMS_VERSION, ServiceType, UserRole } from '@destrabe/shared';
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

const { capturedSendOtps, sendOtpMock } = vi.hoisted(() => ({
  capturedSendOtps: [] as { phoneNumber: string; code: string }[],
  sendOtpMock: vi.fn(async (phoneNumber: string, code: string) => {
    capturedSendOtps.push({ phoneNumber, code });
  }),
}));
vi.mock('../../src/lib/plivo', () => ({ sendOtp: sendOtpMock }));

import { createApp } from '../../src/app';

const prisma = createPrismaClient();

const TABLES = [
  'PhotoUploadLog',
  'ServicePhoto',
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
});
beforeEach(async () => {
  await truncateAll();
  capturedSendOtps.length = 0;
});
afterAll(async () => {
  await truncateAll();
  await prisma.$disconnect();
});

type Agent = ReturnType<typeof request.agent>;

async function authenticateAs(
  phoneNumber: string,
  role: UserRole,
): Promise<Agent> {
  const agent = request.agent(createApp());
  await agent.post('/api/auth/phone-number/send-otp').send({ phoneNumber });
  const code = capturedSendOtps.at(-1)!.code;
  const verify = await agent
    .post('/api/auth/phone-number/verify')
    .send({ acceptedTermsVersion: TERMS_VERSION, phoneNumber, code });
  expect(verify.status).toBeLessThan(300);
  if (role !== UserRole.CLIENT) {
    await prisma.user.update({ where: { phoneNumber }, data: { role } });
  }
  return agent;
}

const ORIGIN = { lat: 10.391049, lng: -75.479426 };
const LINK = 'https://example.com/foto-vieja.jpg';
const CLIENT_PHONE = '+573009100001';
const OPERATOR_PHONE = '+573009100002';
const ADMIN_PHONE = '+573009100003';

async function legacyService(clientPhone: string) {
  const client = await authenticateAs(clientPhone, UserRole.CLIENT);
  const created = await client.post('/services').send({
    type: ServiceType.BREAKDOWN,
    originLat: ORIGIN.lat,
    originLng: ORIGIN.lng,
    destLat: 10.42,
    destLng: -75.54,
    vehicleType: 'CAR',
    vehicleDescription: 'Chevrolet Spark',
  });
  expect(created.status).toBe(201);
  await prisma.service.update({
    where: { id: created.body.id },
    data: { photoUrl: LINK },
  });
  return { client, serviceId: created.body.id as string };
}

describe('#295 — la solicitud ya no usa el enlace de foto', () => {
  it('POST /services ignora photoUrl y no lo guarda', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const res = await client.post('/services').send({
      type: ServiceType.BREAKDOWN,
      originLat: ORIGIN.lat,
      originLng: ORIGIN.lng,
      destLat: 10.42,
      destLng: -75.54,
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      photoUrl: LINK,
    });
    expect(res.status).toBe(201);
    expect(res.body).not.toHaveProperty('photoUrl');
    const row = await prisma.service.findUniqueOrThrow({
      where: { id: res.body.id },
    });
    expect(row.photoUrl).toBeNull();
  });

  it('ninguna vista devuelve el enlace, ni aunque la fila lo conserve', async () => {
    const { client, serviceId } = await legacyService(CLIENT_PHONE);
    const operator = await authenticateAs(OPERATOR_PHONE, UserRole.OPERATOR);
    const user = await prisma.user.findUniqueOrThrow({
      where: { phoneNumber: OPERATOR_PHONE },
    });
    await prisma.operatorProfile.create({
      data: {
        userId: user.id,
        truckType: 'Grua',
        licensePlate: 'ABC123',
        available: true,
      },
    });
    const admin = await authenticateAs(ADMIN_PHONE, UserRole.ADMIN);

    const list = await client.get('/services');
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0]).not.toHaveProperty('photoUrl');

    for (const agent of [client, operator, admin]) {
      const detail = await agent.get(`/services/${serviceId}`);
      expect(detail.status).toBe(200);
      expect(detail.body).not.toHaveProperty('photoUrl');
    }

    const nearby = await operator
      .get('/services/nearby')
      .query({ lat: ORIGIN.lat, lng: ORIGIN.lng, radiusKm: 5 });
    expect(nearby.status).toBe(200);
    expect(nearby.body).toHaveLength(1);
    expect(nearby.body[0]).not.toHaveProperty('photoUrl');
  });

  it('la respuesta de cancelar tampoco lo devuelve', async () => {
    const { client, serviceId } = await legacyService(CLIENT_PHONE);
    const res = await client
      .patch(`/services/${serviceId}/status`)
      .send({ status: 'CANCELLED' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');
    expect(res.body).not.toHaveProperty('photoUrl');
  });
});

describe('#295 — migración que vacía los enlaces', () => {
  it('pone en NULL los enlaces de las solicitudes y no toca el perfil de la grúa', async () => {
    const { serviceId } = await legacyService(CLIENT_PHONE);
    const user = await prisma.user.findUniqueOrThrow({
      where: { phoneNumber: CLIENT_PHONE },
    });
    await prisma.operatorProfile.create({
      data: {
        userId: user.id,
        truckType: 'Grua',
        licensePlate: 'ABC123',
        photoUrl: 'https://example.com/grua.jpg',
      },
    });

    const sql = readFileSync(
      join(
        __dirname,
        '../../prisma/migrations/20261230150000_clear_service_photo_urls/migration.sql',
      ),
      'utf8',
    )
      .split(';')
      .map((statement) => statement.trim())
      .filter((statement) => statement.startsWith('UPDATE'));
    expect(sql).toHaveLength(1);
    for (const statement of sql) await prisma.$executeRawUnsafe(statement);

    const service = await prisma.service.findUniqueOrThrow({
      where: { id: serviceId },
    });
    expect(service.photoUrl).toBeNull();
    const profile = await prisma.operatorProfile.findFirstOrThrow();
    expect(profile.photoUrl).toBe('https://example.com/grua.jpg');
  });
});
