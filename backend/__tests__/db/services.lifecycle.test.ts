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

async function seedService(opts: {
  status: ServiceStatus;
  lat: number;
  lng: number;
  phoneNumber?: string;
}) {
  const user = await prisma.user.create({
    data: {
      phoneNumber:
        opts.phoneNumber ?? `+57300${Math.random().toString(36).slice(2, 8)}`,
    },
  });
  const cp = await prisma.clientProfile.create({ data: { userId: user.id } });
  return prisma.service.create({
    data: {
      clientProfileId: cp.id,
      type: ServiceType.BREAKDOWN,
      status: opts.status,
      originLat: opts.lat,
      originLng: opts.lng,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
  });
}

const CLIENT_PHONE = '+573001234600';
const OPERATOR_PHONE = '+573001234601';
const CLIENT2_PHONE = '+573001234602';

const QUERY = { lat: 4.65, lng: -74.1 };
const FAR_LAT = 4.65 + 0.09;

describe('POST /services (REQ-002) — CLIENT crea servicio PENDING', () => {
  it('400 sin destino en una varada y no crea el servicio', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);

    const res = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
    });

    expect(res.status).toBe(400);
    expect(await prisma.service.count()).toBe(0);
  });

  it('400 sin destino en un traslado', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);

    const res = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.TRANSFER,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
    });

    expect(res.status).toBe(400);
  });

  it('guarda el destino de una varada', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);

    const res = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
      destLat: 4.7,
      destLng: -74.05,
    });

    expect(res.status).toBe(201);
    const svc = await prisma.service.findFirstOrThrow();
    expect([svc.destLat, svc.destLng]).toEqual([4.7, -74.05]);
  });

  it('una solicitud anterior sin destino se sigue viendo', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const user = await prisma.user.findFirstOrThrow({
      where: { phoneNumber: CLIENT_PHONE },
    });
    const cp = await prisma.clientProfile.create({ data: { userId: user.id } });
    const old = await prisma.service.create({
      data: {
        clientProfileId: cp.id,
        type: ServiceType.BREAKDOWN,
        status: ServiceStatus.PENDING,
        originLat: QUERY.lat,
        originLng: QUERY.lng,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    const list = await client.get('/services');
    const detail = await client.get(`/services/${old.id}`);

    expect(list.status).toBe(200);
    expect(list.body.items[0]).toMatchObject({ destLat: null, destLng: null });
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({ destLat: null, destLng: null });
  });

  it('201 con status PENDING + ClientProfile lazy upsert', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);

    const res = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
      destLat: 4.7,
      destLng: -74.05,
      description: 'Grúa solicitada en Bogotá',
    });

    expect(res.status).toBe(201);
    expect(res.body.id).toEqual(expect.any(String));
    expect(res.body.status).toBe(ServiceStatus.PENDING);
    expect(res.body.expiresAt).toBeDefined();
    const ttl = new Date(res.body.expiresAt).getTime() - Date.now();
    expect(ttl).toBeGreaterThan(10 * 60 * 1000);
    expect(ttl).toBeLessThan(20 * 60 * 1000);

    const cp = await prisma.clientProfile.findFirst();
    expect(cp).not.toBeNull();

    const svc = await prisma.service.findFirst();
    expect(svc).not.toBeNull();
    expect(svc!.status).toBe(ServiceStatus.PENDING);
  });

  it('401 sin autenticación', async () => {
    const res = await request(createApp()).post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
      destLat: 4.7,
      destLng: -74.05,
    });
    expect(res.status).toBe(401);
  });

  it('403 si el rol no es CLIENT', async () => {
    const operator = await authenticateAs(OPERATOR_PHONE, UserRole.OPERATOR);
    const res = await operator.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
      destLat: 4.7,
      destLng: -74.05,
    });
    expect(res.status).toBe(403);
  });
});

describe('GET /services/:id (REQ-004) — visibilidad por rol', () => {
  it('dueño (CLIENT) ve datos completos incluido client', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const postRes = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
      destLat: 4.7,
      destLng: -74.05,
    });
    const id = postRes.body.id;

    const res = await client.get(`/services/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(id);
    expect(res.body.client).toBeDefined();
    expect(res.body.clientProfileId).toBeDefined();
  });

  it('operador ve datos públicos (sin client/clientProfileId)', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const operator = await authenticateAs(OPERATOR_PHONE, UserRole.OPERATOR);
    const postRes = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
      destLat: 4.7,
      destLng: -74.05,
    });
    const id = postRes.body.id;

    const res = await operator.get(`/services/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(id);
    expect(res.body.client).toBeUndefined();
    expect(res.body.clientProfileId).toBeUndefined();
  });

  it('cliente ajeno recibe 404 (no revela existencia)', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const client2 = await authenticateAs(CLIENT2_PHONE, UserRole.CLIENT);
    const postRes = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
      destLat: 4.7,
      destLng: -74.05,
    });
    const id = postRes.body.id;

    const res = await client2.get(`/services/${id}`);
    expect(res.status).toBe(404);
  });

  it('servicio inexistente → 404', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const res = await client.get('/services/nonexistent-id');
    expect(res.status).toBe(404);
  });
});

describe('PATCH /services/:id/status (REQ-005) — FSM transitions', () => {
  it('dueño (CLIENT) PENDING → CANCELLED → 200', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const postRes = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
      destLat: 4.7,
      destLng: -74.05,
    });
    const id = postRes.body.id;

    const res = await client
      .patch(`/services/${id}/status`)
      .send({ status: ServiceStatus.CANCELLED });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe(ServiceStatus.CANCELLED);

    const svc = await prisma.service.findUnique({ where: { id } });
    expect(svc!.status).toBe(ServiceStatus.CANCELLED);
  });

  it('transición ilegal (PENDING → COMPLETED por CLIENT) → 409 INVALID_TRANSITION', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const postRes = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
      destLat: 4.7,
      destLng: -74.05,
    });
    const id = postRes.body.id;

    const res = await client
      .patch(`/services/${id}/status`)
      .send({ status: ServiceStatus.COMPLETED });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
  });

  it('dueño no activa por PATCH su servicio QUOTED → 409 y nada cambia', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const postRes = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: QUERY.lat,
      originLng: QUERY.lng,
      destLat: 4.7,
      destLng: -74.05,
    });
    const id = postRes.body.id;
    await prisma.service.update({
      where: { id },
      data: { status: ServiceStatus.QUOTED },
    });

    const res = await client
      .patch(`/services/${id}/status`)
      .send({ status: ServiceStatus.ACTIVE });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
    const service = await prisma.service.findUniqueOrThrow({ where: { id } });
    expect(service.status).toBe(ServiceStatus.QUOTED);
    expect(service.assignedOperatorProfileId).toBeNull();
    expect(await prisma.payment.count({ where: { serviceId: id } })).toBe(0);
  });
});

describe('GET /services/nearby (REQ-003/010) — PostGIS ST_DWithin', () => {
  it('devuelve solo PENDING dentro del radio', async () => {
    await seedService({
      status: ServiceStatus.PENDING,
      lat: QUERY.lat,
      lng: QUERY.lng,
      phoneNumber: '+573002000001',
    });
    await seedService({
      status: ServiceStatus.PENDING,
      lat: FAR_LAT,
      lng: QUERY.lng,
      phoneNumber: '+573002000002',
    });
    await seedService({
      status: ServiceStatus.COMPLETED,
      lat: QUERY.lat,
      lng: QUERY.lng,
      phoneNumber: '+573002000003',
    });

    const operator = await authenticateAs(OPERATOR_PHONE, UserRole.OPERATOR);
    const res = await operator
      .get('/services/nearby')
      .query({ lat: QUERY.lat, lng: QUERY.lng, radiusKm: 1 });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].status).toBe(ServiceStatus.PENDING);
    expect(res.body[0].client).toBeUndefined();
    expect(res.body[0].clientProfileId).toBeUndefined();
  });

  it('radio amplio (15km) incluye el PENDING lejano', async () => {
    await seedService({
      status: ServiceStatus.PENDING,
      lat: FAR_LAT,
      lng: QUERY.lng,
      phoneNumber: '+573002000010',
    });
    const operator = await authenticateAs(OPERATOR_PHONE, UserRole.OPERATOR);
    const res = await operator
      .get('/services/nearby')
      .query({ lat: QUERY.lat, lng: QUERY.lng, radiusKm: 15 });

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it('403 si el rol no es OPERATOR', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const res = await client
      .get('/services/nearby')
      .query({ lat: QUERY.lat, lng: QUERY.lng });
    expect(res.status).toBe(403);
  });
});

describe('init_postgis migration (REQ-010) — idempotente', () => {
  it('la extensión postgis está instalada en pg_extension', async () => {
    const rows = await prisma.$queryRaw<
      Array<{ extname: string }>
    >`SELECT extname FROM pg_extension WHERE extname = 'postgis'`;
    expect(rows).toHaveLength(1);
    expect(rows[0].extname).toBe('postgis');
  });

  it('CREATE EXTENSION IF NOT EXISTS es idempotente (no lanza)', async () => {
    await expect(
      prisma.$executeRawUnsafe('CREATE EXTENSION IF NOT EXISTS postgis;'),
    ).resolves.toBeDefined();
  });
});
