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
import sharp from 'sharp';
import {
  ServiceStatus,
  ServiceType,
  TERMS_VERSION,
  UserRole,
} from '@destrabe/shared';
import { createPrismaClient } from '../../src/lib/prisma';
import { startFakeBucket, type FakeBucket } from '../helpers/fakeBucket';

const { capturedSendOtps, sendOtpMock } = vi.hoisted(() => ({
  capturedSendOtps: [] as { phoneNumber: string; code: string }[],
  sendOtpMock: vi.fn(async (phoneNumber: string, code: string) => {
    capturedSendOtps.push({ phoneNumber, code });
  }),
}));
vi.mock('../../src/lib/plivo', () => ({ sendOtp: sendOtpMock }));

import { createApp } from '../../src/app';
import { S3PhotoStorage, type PhotoStorage } from '../../src/lib/photoStorage';
import { roundCoord } from '../../src/services/serviceAccess';

const prisma = createPrismaClient();
const BUCKET = 'fotos-vehiculos';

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

let bucket: FakeBucket;
let storage: PhotoStorage;

beforeAll(async () => {
  await prisma.$connect();
  bucket = await startFakeBucket(BUCKET);
  storage = new S3PhotoStorage({
    endpoint: bucket.url,
    region: 'sa-bogota-1',
    bucket: BUCKET,
    accessKeyId: 'llave',
    secretAccessKey: 'secreto',
  });
});

beforeEach(async () => {
  await truncateAll();
  bucket.objects.clear();
  capturedSendOtps.length = 0;
});

afterAll(async () => {
  await truncateAll();
  await prisma.$disconnect();
  await bucket.close();
});

type Agent = ReturnType<typeof request.agent>;

let phoneSeq = 0;
function nextPhone() {
  phoneSeq += 1;
  return `+57300710${String(phoneSeq).padStart(4, '0')}`;
}

async function login(role: UserRole): Promise<Agent> {
  const phoneNumber = nextPhone();
  const agent = request.agent(createApp({ photoStorage: storage }));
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

const PROFILE = { truckType: 'Grúa de plataforma', licensePlate: 'TKM482' };

async function operatorCarrying(vehicleTypes: string[]): Promise<Agent> {
  const agent = await login(UserRole.OPERATOR);
  const res = await agent
    .post('/api/operator/profile')
    .send({ ...PROFILE, available: true, vehicleTypes });
  expect(res.status).toBe(201);
  return agent;
}

const ORIGIN = { lat: 10.391049, lng: -75.479426 };
const NEAR = { lat: ORIGIN.lat, lng: ORIGIN.lng, radiusKm: 5 };

async function createService(
  client: Agent,
  vehicleType: string,
): Promise<string> {
  const res = await client.post('/services').send({
    vehicleType,
    vehicleDescription: 'Chevrolet NPR',
    type: ServiceType.BREAKDOWN,
    originLat: ORIGIN.lat,
    originLng: ORIGIN.lng,
    destLat: 10.423456,
    destLng: -75.548765,
  });
  expect(res.status).toBe(201);
  return res.body.id;
}

async function legacyService(client: Agent): Promise<string> {
  const id = await createService(client, 'CAR');
  await prisma.service.update({
    where: { id },
    data: { vehicleType: null, vehicleDescription: null },
  });
  return id;
}

async function nearbyIds(operator: Agent): Promise<string[]> {
  const res = await operator.get('/services/nearby').query(NEAR);
  expect(res.status).toBe(200);
  return (res.body as { id: string }[]).map((s) => s.id);
}

const quote = (operator: Agent, serviceId: string) =>
  operator
    .post(`/services/${serviceId}/quotes`)
    .send({ amount: 90000, estimatedMinutes: 25 });

async function uploadPhoto(client: Agent, serviceId: string): Promise<string> {
  const body = await sharp({
    create: { width: 64, height: 48, channels: 3, background: '#c03020' },
  })
    .jpeg()
    .toBuffer();
  const res = await client
    .post(`/services/${serviceId}/photos`)
    .set('Content-Type', 'image/jpeg')
    .send(body);
  expect(res.status).toBe(201);
  return res.body.id;
}

describe('vehículos que carga — perfil', () => {
  it('crear el perfil exige al menos un tipo válido', async () => {
    const agent = await login(UserRole.OPERATOR);
    for (const vehicleTypes of [undefined, [], ['AVION'], ['CAR', 'CAR']]) {
      const res = await agent
        .post('/api/operator/profile')
        .send({ ...PROFILE, vehicleTypes });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }
    expect(await prisma.operatorProfile.count()).toBe(0);
  });

  it('guarda la lista, la devuelve en /api/me y se cambia con PATCH', async () => {
    const agent = await operatorCarrying(['CAR', 'PICKUP_SUV']);
    const me = await agent.get('/api/me');
    expect(me.body.operatorProfile.vehicleTypes).toEqual(['CAR', 'PICKUP_SUV']);

    const patched = await agent
      .patch('/api/operator/profile')
      .send({ vehicleTypes: ['VAN'] });
    expect(patched.status).toBe(200);
    expect(patched.body.vehicleTypes).toEqual(['VAN']);
    const again = await agent.get('/api/me');
    expect(again.body.operatorProfile.vehicleTypes).toEqual(['VAN']);
  });

  it('PATCH sin tipos responde 400 y no cambia la lista', async () => {
    const agent = await operatorCarrying(['CAR']);
    for (const body of [{ vehicleTypes: [] }, {}, { truckType: 'Otra' }]) {
      const res = await agent.patch('/api/operator/profile').send(body);
      expect(res.status).toBe(400);
    }
    const me = await agent.get('/api/me');
    expect(me.body.operatorProfile.vehicleTypes).toEqual(['CAR']);
  });

  it('PATCH sin perfil responde 404 y un cliente recibe 403', async () => {
    const noProfile = await login(UserRole.OPERATOR);
    const res = await noProfile
      .patch('/api/operator/profile')
      .send({ vehicleTypes: ['CAR'] });
    expect(res.status).toBe(404);

    const client = await login(UserRole.CLIENT);
    const denied = await client
      .patch('/api/operator/profile')
      .send({ vehicleTypes: ['CAR'] });
    expect(denied.status).toBe(403);
  });

  it('un perfil creado sin la lista queda con los 5 tipos', async () => {
    const agent = await login(UserRole.OPERATOR);
    const me = await agent.get('/api/me');
    await prisma.operatorProfile.create({
      data: {
        userId: me.body.user.id,
        truckType: 'Grúa',
        licensePlate: 'ABC123',
      },
    });
    const after = await agent.get('/api/me');
    expect(after.body.operatorProfile.vehicleTypes).toEqual([
      'MOTORCYCLE',
      'CAR',
      'PICKUP_SUV',
      'VAN',
      'TRUCK_BUS',
    ]);
  });
});

describe('vehículos que carga — solicitudes', () => {
  it('cercanos trae solo los tipos marcados y las solicitudes sin tipo', async () => {
    const client = await login(UserRole.CLIENT);
    const car = await createService(client, 'CAR');
    const truck = await createService(client, 'TRUCK_BUS');
    const legacy = await legacyService(client);

    const carOnly = await operatorCarrying(['CAR']);
    expect((await nearbyIds(carOnly)).sort()).toEqual([car, legacy].sort());

    const trucks = await operatorCarrying(['TRUCK_BUS', 'VAN']);
    expect((await nearbyIds(trucks)).sort()).toEqual([truck, legacy].sort());

    await carOnly
      .patch('/api/operator/profile')
      .send({ vehicleTypes: ['TRUCK_BUS'] });
    expect((await nearbyIds(carOnly)).sort()).toEqual([truck, legacy].sort());
  });

  it('un operador sin perfil ve todos los tipos, como antes', async () => {
    const client = await login(UserRole.CLIENT);
    const truck = await createService(client, 'TRUCK_BUS');
    const noProfile = await login(UserRole.OPERATOR);
    expect(await nearbyIds(noProfile)).toEqual([truck]);
    expect((await noProfile.get(`/services/${truck}`)).status).toBe(200);
  });

  it('el filtro por tipo no cambia el filtro por distancia', async () => {
    const client = await login(UserRole.CLIENT);
    const id = await createService(client, 'CAR');
    const operator = await operatorCarrying(['CAR']);
    const shown = { lat: roundCoord(ORIGIN.lat), lng: roundCoord(ORIGIN.lng) };
    const exact = await operator
      .get('/services/nearby')
      .query({ ...ORIGIN, radiusKm: 1 });
    const rounded = await operator
      .get('/services/nearby')
      .query({ ...shown, radiusKm: 1 });
    expect(exact.body.map((s: { id: string }) => s.id)).toEqual([id]);
    expect(rounded.body).toEqual(exact.body);
  });

  it('cotizar un tipo no marcado responde 409 y no crea la cotización', async () => {
    const client = await login(UserRole.CLIENT);
    const truck = await createService(client, 'TRUCK_BUS');
    const operator = await operatorCarrying(['CAR']);

    const res = await quote(operator, truck);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('VEHICLE_TYPE_NOT_CARRIED');
    expect(await prisma.quote.count()).toBe(0);
    const service = await prisma.service.findUniqueOrThrow({
      where: { id: truck },
    });
    expect(service.status).toBe(ServiceStatus.PENDING);
  });

  it('una solicitud sin tipo se cotiza con cualquier lista', async () => {
    const client = await login(UserRole.CLIENT);
    const legacy = await legacyService(client);
    const operator = await operatorCarrying(['MOTORCYCLE']);
    expect((await quote(operator, legacy)).status).toBe(201);
  });

  it('la vista previa y las fotos siguen la misma regla', async () => {
    const client = await login(UserRole.CLIENT);
    const truck = await createService(client, 'TRUCK_BUS');
    const photo = await uploadPhoto(client, truck);
    const carOnly = await operatorCarrying(['CAR']);
    const trucks = await operatorCarrying(['TRUCK_BUS']);

    expect((await trucks.get(`/services/${truck}`)).status).toBe(200);
    expect(
      (await trucks.get(`/services/${truck}/photos/${photo}`)).status,
    ).toBe(200);

    const preview = await carOnly.get(`/services/${truck}`);
    expect(preview.status).toBe(404);
    expect(preview.body.code).toBe('NOT_FOUND');
    expect(
      (await carOnly.get(`/services/${truck}/photos/${photo}`)).status,
    ).toBe(404);
  });

  it('cambiar la lista no afecta lo cotizado ni lo asignado', async () => {
    const client = await login(UserRole.CLIENT);
    const car = await createService(client, 'CAR');
    const photo = await uploadPhoto(client, car);
    const operator = await operatorCarrying(['CAR']);
    const sent = await quote(operator, car);
    expect(sent.status).toBe(201);

    await operator
      .patch('/api/operator/profile')
      .send({ vehicleTypes: ['MOTORCYCLE'] });

    expect((await operator.get(`/services/${car}`)).status).toBe(200);
    expect(
      (await operator.get(`/services/${car}/photos/${photo}`)).status,
    ).toBe(200);
    const quotes = await client.get(`/services/${car}/quotes`);
    expect(quotes.body.map((q: { id: string }) => q.id)).toEqual([
      sent.body.id,
    ]);

    const accepted = await client
      .post(`/quotes/${sent.body.id}/accept`)
      .send({ expectedAmount: 90000 });
    expect(accepted.status).toBe(200);
    const assigned = await operator.get(`/services/${car}`);
    expect(assigned.status).toBe(200);
    expect(assigned.body.status).toBe(ServiceStatus.AWAITING_PAYMENT);
  });
});
