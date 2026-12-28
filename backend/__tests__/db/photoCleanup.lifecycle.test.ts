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
import { captured } from '../helpers/mockLogger';

const { capturedSendOtps, sendOtpMock } = vi.hoisted(() => {
  process.env.PHOTO_UPLOADS_PER_HOUR = '6';
  return {
    capturedSendOtps: [] as { phoneNumber: string; code: string }[],
    sendOtpMock: vi.fn(async (phoneNumber: string, code: string) => {
      capturedSendOtps.push({ phoneNumber, code });
    }),
  };
});
vi.mock('../../src/lib/plivo', () => ({ sendOtp: sendOtpMock }));
vi.mock('../../src/lib/logger', async (orig) =>
  (await import('../helpers/mockLogger')).withCapturedLogger(await orig()),
);

import { createApp } from '../../src/app';
import { S3PhotoStorage, type PhotoStorage } from '../../src/lib/photoStorage';
import { settleSimulatedPayment } from '../../src/services/paymentSettlement';
import { expireOverdueServices } from '../../src/jobs/serviceExpiry.job';
import { cleanUpPhotos } from '../../src/services/photoCleanup';

const prisma = createPrismaClient();
const BUCKET = 'fotos-prueba';

const TABLES = [
  'PhotoDeletion',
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
const STORAGE_TIMEOUT_MS = 400;

beforeAll(async () => {
  await prisma.$connect();
  bucket = await startFakeBucket(BUCKET);
  storage = new S3PhotoStorage(
    {
      endpoint: bucket.url,
      region: 'sa-bogota-1',
      bucket: BUCKET,
      accessKeyId: 'llave',
      secretAccessKey: 'secreto',
    },
    { timeoutMs: STORAGE_TIMEOUT_MS },
  );
});

beforeEach(async () => {
  await truncateAll();
  bucket.objects.clear();
  bucket.down = false;
  bucket.hanging = false;
  bucket.pageSize = 1000;
  bucket.failing.clear();
  bucket.notFoundOnDelete = false;
  captured.clear();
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
  return `+57300794${String(phoneSeq).padStart(4, '0')}`;
}

async function login(
  role: UserRole,
  photoStorage: PhotoStorage | null = storage,
): Promise<Agent> {
  const phoneNumber = nextPhone();
  const agent = request.agent(createApp({ photoStorage }));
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

async function operator() {
  const agent = await login(UserRole.OPERATOR);
  const me = await agent.get('/api/me');
  await prisma.operatorProfile.create({
    data: {
      userId: me.body.user.id,
      truckType: 'Grúa de plataforma',
      licensePlate: 'ABC123',
      available: true,
    },
  });
  return agent;
}

async function createService(client: Agent): Promise<string> {
  const res = await client.post('/services').send({
    vehicleType: 'CAR',
    vehicleDescription: 'Chevrolet Spark',
    type: ServiceType.BREAKDOWN,
    originLat: 10.391049,
    originLng: -75.479426,
    destLat: 10.423456,
    destLng: -75.548765,
  });
  expect(res.status).toBe(201);
  return res.body.id;
}

async function jpeg(color = '#c03020', withGps = false): Promise<Buffer> {
  const image = sharp({
    create: { width: 64, height: 48, channels: 3, background: color },
  });
  return (
    withGps
      ? image.withExif({
          IFD0: { Make: 'TelefonoDePrueba' },
          IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '10/1 23/1 28/1' },
        })
      : image
  )
    .jpeg()
    .toBuffer();
}

function upload(client: Agent, serviceId: string, body: Buffer) {
  return client
    .post(`/services/${serviceId}/photos`)
    .set('Content-Type', 'image/jpeg')
    .send(body);
}

async function uploadOk(client: Agent, serviceId: string): Promise<string> {
  const res = await upload(client, serviceId, await jpeg());
  expect(res.status).toBe(201);
  return res.body.id;
}

function getPhoto(agent: Agent, serviceId: string, photoId: string) {
  return agent
    .get(`/services/${serviceId}/photos/${photoId}`)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });
}

async function acceptQuote(client: Agent, op: Agent, serviceId: string) {
  const quote = await op
    .post(`/services/${serviceId}/quotes`)
    .send({ amount: 50000, estimatedMinutes: 20 });
  expect(quote.status).toBe(201);
  const accept = await client
    .post(`/quotes/${quote.body.id}/accept`)
    .send({ expectedAmount: 50000 });
  expect(accept.status).toBe(200);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const T0 = new Date('2027-01-10T15:00:00.000Z');

const ROUNDS = 5;

const at = (days: number) => new Date(T0.getTime() + days * DAY_MS);

async function closedAt(serviceId: string, when: Date) {
  await prisma.$executeRaw`
    UPDATE "Service" SET "updatedAt" = ${when} WHERE id = ${serviceId}`;
}

async function cancel(client: Agent, serviceId: string) {
  const res = await client
    .patch(`/services/${serviceId}/status`)
    .send({ status: ServiceStatus.CANCELLED });
  expect(res.status).toBe(200);
}

async function activeService(client: Agent, op: Agent): Promise<string> {
  const serviceId = await createService(client);
  await uploadOk(client, serviceId);
  await acceptQuote(client, op, serviceId);
  const payment = await prisma.payment.findUniqueOrThrow({
    where: { serviceId },
  });
  await settleSimulatedPayment(payment.id, 'CONFIRMED');
  return serviceId;
}

const keysOf = async (serviceId: string) =>
  (await prisma.servicePhoto.findMany({ where: { serviceId } })).map(
    (photo) => photo.key,
  );

describe('plazo de 90 días', () => {
  it('un servicio cancelado conserva las fotos a los 89 días y las pierde a los 90', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);
    const [key] = await keysOf(serviceId);
    await cancel(client, serviceId);
    await closedAt(serviceId, T0);

    await cleanUpPhotos({ storage, now: at(89) });
    expect((await getPhoto(client, serviceId, photoId)).status).toBe(200);
    expect(bucket.objects.has(key!)).toBe(true);

    await cleanUpPhotos({ storage, now: at(90) });
    expect((await getPhoto(client, serviceId, photoId)).status).toBe(404);
    expect((await client.get(`/services/${serviceId}`)).body.photos).toEqual(
      [],
    );
    expect(bucket.objects.has(key!)).toBe(false);
    expect(await prisma.photoDeletion.count()).toBe(0);
  });

  it('también borra las de un servicio terminado y las de una solicitud vencida', async () => {
    const client = await login(UserRole.CLIENT);
    const op = await operator();
    const done = await activeService(client, op);
    const complete = await op
      .patch(`/services/${done}/status`)
      .send({ status: ServiceStatus.COMPLETED });
    expect(complete.status).toBe(200);
    const expired = await createService(client);
    await uploadOk(client, expired);
    await prisma.service.update({
      where: { id: expired },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await expireOverdueServices()).toBe(1);
    await closedAt(done, T0);
    await closedAt(expired, T0);

    await cleanUpPhotos({ storage, now: at(90) });

    expect(await prisma.servicePhoto.count()).toBe(0);
    expect(bucket.objects.size).toBe(0);
  });

  it('no borra las de una solicitud abierta, por confirmar o activa', async () => {
    const client = await login(UserRole.CLIENT);
    const op = await operator();
    const open = await createService(client);
    await uploadOk(client, open);
    const awaiting = await createService(client);
    await uploadOk(client, awaiting);
    await acceptQuote(client, op, awaiting);
    const active = await activeService(client, await operator());
    for (const id of [open, awaiting, active]) await closedAt(id, T0);
    const statuses = await prisma.service.findMany({
      select: { status: true },
      orderBy: { status: 'asc' },
    });
    expect(statuses.map((s) => s.status)).toEqual([
      ServiceStatus.PENDING,
      ServiceStatus.AWAITING_PAYMENT,
      ServiceStatus.ACTIVE,
    ]);

    await cleanUpPhotos({ storage, now: at(400) });

    expect(await prisma.servicePhoto.count()).toBe(3);
    expect(bucket.objects.size).toBe(3);
  });
});

describe('eliminar la cuenta', () => {
  it('las fotos dejan de verse aunque el bucket falle y el archivo se borra al volver', async () => {
    const admin = await login(UserRole.ADMIN);
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);
    bucket.down = true;

    expect((await client.delete('/api/me')).status).toBe(204);

    expect((await getPhoto(admin, serviceId, photoId)).status).toBe(404);
    expect((await admin.get(`/services/${serviceId}`)).body.photos).toEqual([]);

    await cleanUpPhotos({ storage, now: new Date() });
    expect(bucket.objects.size).toBe(1);
    expect(await prisma.photoDeletion.count()).toBe(1);

    bucket.down = false;
    await cleanUpPhotos({ storage, now: new Date() });
    expect(bucket.objects.size).toBe(0);
    expect(await prisma.photoDeletion.count()).toBe(0);
  });

  it('eliminar la cuenta y subir una foto a la vez no deja fotos sin dueño', async () => {
    const photo = await jpeg();
    for (let round = 0; round < ROUNDS; round += 1) {
      const client = await login(UserRole.CLIENT);
      const serviceId = await createService(client);
      await uploadOk(client, serviceId);

      const [deletion] = await Promise.all([
        client.delete('/api/me'),
        upload(client, serviceId, photo),
      ]);

      expect(deletion.status).toBe(204);
      expect(await prisma.servicePhoto.count({ where: { serviceId } })).toBe(0);
    }

    await cleanUpPhotos({ storage, now: new Date(Date.now() + 2 * HOUR_MS) });
    expect(bucket.objects.size).toBe(0);
    expect(await prisma.photoDeletion.count()).toBe(0);
  });
});

describe('archivos sin registro', () => {
  it('borra los de más de una hora y deja los recientes, los registrados y otras carpetas', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    await uploadOk(client, serviceId);
    const [registered] = await keysOf(serviceId);
    const now = new Date(Date.now() + 3 * HOUR_MS);
    const put = (key: string, age: number) =>
      bucket.objects.set(key, {
        body: Buffer.from('x'),
        contentType: 'image/jpeg',
        lastModified: new Date(now.getTime() - age),
      });
    put('service-photos/viejo/a.jpg', 2 * HOUR_MS);
    put('service-photos/viejo/b.jpg', 90 * DAY_MS);
    put('service-photos/viejo/c.jpg', HOUR_MS + 1000);
    put('service-photos/nuevo/a.jpg', 10 * 60 * 1000);
    put('truck-photos/op/a.jpg', 90 * DAY_MS);
    bucket.pageSize = 2;

    await cleanUpPhotos({ storage, now });

    expect([...bucket.objects.keys()].sort()).toEqual(
      [
        registered!,
        'service-photos/nuevo/a.jpg',
        'truck-photos/op/a.jpg',
      ].sort(),
    );
  });

  it('si el bucket falla, la pasada termina sin error y no borra registros', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    await uploadOk(client, serviceId);
    bucket.down = true;

    await expect(
      cleanUpPhotos({ storage, now: new Date(Date.now() + 3 * HOUR_MS) }),
    ).resolves.toBeUndefined();

    expect(await prisma.servicePhoto.count()).toBe(1);
  });
});

describe('apagado', () => {
  it('con la señal abortada no toca el bucket', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    await uploadOk(client, serviceId);
    await cancel(client, serviceId);
    await closedAt(serviceId, T0);
    const stopping = new AbortController();
    stopping.abort();

    await cleanUpPhotos({ storage, now: at(90), signal: stopping.signal });

    expect(bucket.objects.size).toBe(1);
  });
});

function putObject(key: string, lastModified: Date) {
  bucket.objects.set(key, {
    body: Buffer.from('x'),
    contentType: 'image/jpeg',
    lastModified,
  });
}

async function queueDeletion(key: string, createdAt: Date) {
  await prisma.photoDeletion.create({ data: { key, createdAt } });
}

describe('salvaguarda de los archivos sin registro', () => {
  it('con la base vacía no borra las fotos del bucket y deja un error en el log', async () => {
    const now = new Date(Date.now() + 3 * HOUR_MS);
    for (let i = 0; i < 5; i += 1) {
      putObject(
        `service-photos/otra-base/${i}.jpg`,
        new Date(now.getTime() - 2 * HOUR_MS),
      );
    }

    await cleanUpPhotos({ storage, now });

    expect(bucket.objects.size).toBe(5);
    expect(captured.entries()).toContainEqual(
      expect.objectContaining({
        level: 50,
        event: 'photo_orphan_guard',
        orphans: 5,
        listed: 5,
      }),
    );
  });

  it('con más de 20 sin registro no borra ninguno, aunque sean pocos frente al total', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const now = new Date(Date.now() + 3 * HOUR_MS);
    const old = new Date(now.getTime() - 2 * HOUR_MS);
    const rows = Array.from({ length: 60 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      serviceId,
      key: `service-photos/${serviceId}/${i}.jpg`,
    }));
    await prisma.servicePhoto.createMany({ data: rows });
    for (const row of rows) putObject(row.key, old);
    for (let i = 0; i < 21; i += 1) {
      putObject(`service-photos/huerfano/${i}.jpg`, old);
    }

    await cleanUpPhotos({ storage, now });

    expect(bucket.objects.size).toBe(81);
    expect(captured.entries()).toContainEqual(
      expect.objectContaining({ level: 50, event: 'photo_orphan_guard' }),
    );
  });
});

describe('cola de borrados', () => {
  it('dos pasadas a la vez no se estorban', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      for (let i = 0; i < 5; i += 1) {
        const key = `service-photos/cola-${round}/${i}.jpg`;
        putObject(key, new Date());
        await queueDeletion(key, new Date(Date.now() - (10 - i) * 1000));
      }

      await expect(
        Promise.all([
          cleanUpPhotos({ storage, now: new Date() }),
          cleanUpPhotos({ storage, now: new Date() }),
        ]),
      ).resolves.toEqual([undefined, undefined]);

      expect(await prisma.photoDeletion.count()).toBe(0);
      expect(bucket.objects.size).toBe(0);
    }
  });

  it('una clave que siempre falla no traba las demás', async () => {
    const stuck = 'service-photos/trabada/a.jpg';
    bucket.failing.add(stuck);
    putObject(stuck, new Date());
    await queueDeletion(stuck, new Date(Date.now() - 60_000));
    for (let i = 0; i < 3; i += 1) {
      const key = `service-photos/cola/${i}.jpg`;
      putObject(key, new Date());
      await queueDeletion(key, new Date(Date.now() - 30_000 + i));
    }

    await cleanUpPhotos({ storage, now: new Date() });

    expect([...bucket.objects.keys()]).toEqual([stuck]);
    expect(
      (await prisma.photoDeletion.findMany()).map((row) => row.key),
    ).toEqual([stuck]);
  });

  it('un archivo sin registro que falla no traba los demás', async () => {
    const now = new Date(Date.now() + 3 * HOUR_MS);
    const old = new Date(now.getTime() - 2 * HOUR_MS);
    const stuck = 'service-photos/huerfano/a.jpg';
    bucket.failing.add(stuck);
    putObject(stuck, old);
    putObject('service-photos/huerfano/b.jpg', old);

    await cleanUpPhotos({ storage, now });

    expect([...bucket.objects.keys()]).toEqual([stuck]);
  });

  it('si el bucket responde 404 al borrar, el archivo cuenta como borrado', async () => {
    bucket.notFoundOnDelete = true;
    await queueDeletion('service-photos/ya-no/a.jpg', new Date());

    await cleanUpPhotos({ storage, now: new Date() });

    expect(await prisma.photoDeletion.count()).toBe(0);
  });
});

describe('operador asignado tras eliminar la cuenta', () => {
  it('ya no ve la foto de un servicio terminado', async () => {
    const client = await login(UserRole.CLIENT);
    const op = await operator();
    const serviceId = await activeService(client, op);
    const [photo] = await prisma.servicePhoto.findMany({
      where: { serviceId },
    });
    const complete = await op
      .patch(`/services/${serviceId}/status`)
      .send({ status: ServiceStatus.COMPLETED });
    expect(complete.status).toBe(200);
    expect((await getPhoto(op, serviceId, photo!.id)).status).toBe(200);

    expect((await client.delete('/api/me')).status).toBe(204);

    expect((await getPhoto(op, serviceId, photo!.id)).status).toBe(404);
  });
});
