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

import { createApp } from '../../src/app';
import { S3PhotoStorage, type PhotoStorage } from '../../src/lib/photoStorage';
import { settleSimulatedPayment } from '../../src/services/paymentSettlement';

const prisma = createPrismaClient();
const BUCKET = 'fotos-prueba';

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
  return `+57300700${String(phoneSeq).padStart(4, '0')}`;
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

describe('disponibilidad', () => {
  it('con bucket, la API dice que hay fotos y sus límites', async () => {
    const client = await login(UserRole.CLIENT);
    const res = await client.get('/api/photos');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      available: true,
      maxPerService: 3,
      maxBytes: 5 * 1024 * 1024,
    });
  });

  it('sin bucket, dice que no hay fotos, no las recibe y oculta las guardadas', async () => {
    const client = await login(UserRole.CLIENT, null);
    const serviceId = await createService(client);
    await prisma.servicePhoto.create({
      data: {
        id: '00000000-0000-4000-8000-000000000001',
        serviceId,
        key: `service-photos/${serviceId}/x.jpg`,
      },
    });

    expect((await client.get('/api/photos')).body.available).toBe(false);

    const res = await upload(client, serviceId, await jpeg());
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('PHOTOS_UNAVAILABLE');

    const detail = await client.get(`/services/${serviceId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.photos).toEqual([]);

    const photo = await getPhoto(
      client,
      serviceId,
      '00000000-0000-4000-8000-000000000001',
    );
    expect(photo.status).toBe(404);
  });
});

describe('subir y quitar', () => {
  it('el dueño sube una foto, la ve en el detalle y la descarga', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);

    const photoId = await uploadOk(client, serviceId);

    const detail = await client.get(`/services/${serviceId}`);
    expect(detail.body.photos).toEqual([{ id: photoId }]);

    const photo = await getPhoto(client, serviceId, photoId);
    expect(photo.status).toBe(200);
    expect(photo.headers['content-type']).toBe('image/jpeg');
    expect(photo.headers['cache-control']).toBe('private, no-cache');
    const [stored] = [...bucket.objects.values()];
    expect(Buffer.compare(photo.body as Buffer, stored!.body)).toBe(0);

    const again = await client
      .get(`/services/${serviceId}/photos/${photoId}`)
      .set('If-None-Match', photo.headers.etag!);
    expect(again.status).toBe(304);
  });

  it('vuelve a codificar la foto y borra el EXIF con la ubicación', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const original = await jpeg('#3060c0', true);
    expect((await sharp(original).metadata()).exif).toBeDefined();

    const res = await upload(client, serviceId, original);
    expect(res.status).toBe(201);

    const [stored] = [...bucket.objects.values()];
    const meta = await sharp(stored!.body).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.exif).toBeUndefined();
    expect(stored!.body.includes('TelefonoDePrueba')).toBe(false);
    expect(stored!.contentType).toBe('image/jpeg');
  });

  it('acepta PNG y WebP y rechaza lo que no es una imagen', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const base = sharp({
      create: { width: 20, height: 20, channels: 3, background: '#0a0' },
    });

    expect(
      (await upload(client, serviceId, await base.clone().png().toBuffer()))
        .status,
    ).toBe(201);
    expect(
      (await upload(client, serviceId, await base.clone().webp().toBuffer()))
        .status,
    ).toBe(201);

    const text = await upload(client, serviceId, Buffer.from('no soy foto'));
    expect(text.status).toBe(400);
    expect(text.body.code).toBe('INVALID_IMAGE');

    const broken = (await jpeg()).subarray(0, 40);
    const res = await upload(client, serviceId, broken);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_IMAGE');
    expect(await prisma.servicePhoto.count()).toBe(2);
  });

  it('rechaza un archivo de más de 5 MB', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const res = await upload(
      client,
      serviceId,
      Buffer.alloc(5 * 1024 * 1024 + 1, 0xff),
    );
    expect(res.status).toBe(413);
    expect(res.body.code).toBe('PHOTO_TOO_LARGE');
    expect(await prisma.servicePhoto.count()).toBe(0);
  });

  it('admite 3 fotos; la cuarta responde 409', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    for (let i = 0; i < 3; i += 1) await uploadOk(client, serviceId);

    const res = await upload(client, serviceId, await jpeg());
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PHOTO_LIMIT_REACHED');
    expect(bucket.objects.size).toBe(3);
  });

  it('dos subidas a la vez no pasan de 3 ni dejan archivos de más', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    await uploadOk(client, serviceId);
    await uploadOk(client, serviceId);

    const body = await jpeg();
    const results = await Promise.all([
      upload(client, serviceId, body),
      upload(client, serviceId, body),
    ]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses[0]).toBe(201);
    expect(statuses[1]).toBe(409);
    expect(await prisma.servicePhoto.count({ where: { serviceId } })).toBe(3);
    expect(bucket.objects.size).toBe(3);
  });

  it('el dueño quita una foto y deja de verse', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);

    const res = await client.delete(`/services/${serviceId}/photos/${photoId}`);
    expect(res.status).toBe(204);
    expect(bucket.objects.size).toBe(0);
    expect((await getPhoto(client, serviceId, photoId)).status).toBe(404);
    expect((await client.get(`/services/${serviceId}`)).body.photos).toEqual(
      [],
    );
    expect(
      (await client.delete(`/services/${serviceId}/photos/${photoId}`)).status,
    ).toBe(404);
  });

  it('otro cliente recibe 404 y un operador 403 al subir o quitar', async () => {
    const client = await login(UserRole.CLIENT);
    const other = await login(UserRole.CLIENT);
    const op = await operator();
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);

    expect((await upload(other, serviceId, await jpeg())).status).toBe(404);
    expect((await upload(other, 'no-existe', await jpeg())).status).toBe(404);
    expect((await upload(op, serviceId, await jpeg())).status).toBe(403);
    expect(
      (await other.delete(`/services/${serviceId}/photos/${photoId}`)).status,
    ).toBe(404);

    const otherService = await createService(other);
    expect(
      (await other.delete(`/services/${otherService}/photos/${photoId}`))
        .status,
    ).toBe(404);
    expect(await prisma.servicePhoto.count()).toBe(1);
  });
});

describe('fotos fijas', () => {
  it('al aceptar una cotización no se suben ni se quitan; al liberarse, sí', async () => {
    const client = await login(UserRole.CLIENT);
    const op = await operator();
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);

    await acceptQuote(client, op, serviceId);

    const add = await upload(client, serviceId, await jpeg());
    expect(add.status).toBe(409);
    expect(add.body.code).toBe('PHOTOS_LOCKED');
    const remove = await client.delete(
      `/services/${serviceId}/photos/${photoId}`,
    );
    expect(remove.status).toBe(409);
    expect(remove.body.code).toBe('PHOTOS_LOCKED');
    expect(bucket.objects.size).toBe(1);

    const withdraw = await op.post(`/services/${serviceId}/withdraw`);
    expect(withdraw.status).toBe(200);

    expect((await upload(client, serviceId, await jpeg())).status).toBe(201);
    expect(
      (await client.delete(`/services/${serviceId}/photos/${photoId}`)).status,
    ).toBe(204);
  });

  it('una solicitud vencida no admite fotos', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    await prisma.service.update({
      where: { id: serviceId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await upload(client, serviceId, await jpeg());
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PHOTOS_LOCKED');
  });
});

describe('quién ve una foto', () => {
  it('cliente dueño, administrador y cualquier operador mientras está abierta', async () => {
    const client = await login(UserRole.CLIENT);
    const other = await login(UserRole.CLIENT);
    const admin = await login(UserRole.ADMIN);
    const op = await operator();
    const opWithoutProfile = await login(UserRole.OPERATOR);
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);

    for (const agent of [client, admin, op, opWithoutProfile]) {
      expect((await getPhoto(agent, serviceId, photoId)).status).toBe(200);
    }
    expect((await getPhoto(other, serviceId, photoId)).status).toBe(404);

    const otherService = await createService(other);
    expect((await getPhoto(other, otherService, photoId)).status).toBe(404);
    expect((await getPhoto(op, otherService, photoId)).status).toBe(404);
  });

  it('el operador no asignado deja de verla al cerrarse; el asignado, al cancelarse', async () => {
    const client = await login(UserRole.CLIENT);
    const admin = await login(UserRole.ADMIN);
    const assigned = await operator();
    const outsider = await operator();
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);

    await acceptQuote(client, assigned, serviceId);
    expect((await getPhoto(assigned, serviceId, photoId)).status).toBe(200);
    expect((await getPhoto(outsider, serviceId, photoId)).status).toBe(404);

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { serviceId },
    });
    await settleSimulatedPayment(payment.id, 'CONFIRMED');
    expect((await getPhoto(assigned, serviceId, photoId)).status).toBe(200);

    const done = await assigned
      .patch(`/services/${serviceId}/status`)
      .send({ status: ServiceStatus.COMPLETED });
    expect(done.status).toBe(200);
    expect((await getPhoto(assigned, serviceId, photoId)).status).toBe(200);
    expect((await getPhoto(outsider, serviceId, photoId)).status).toBe(404);
    expect((await getPhoto(client, serviceId, photoId)).status).toBe(200);
    expect((await getPhoto(admin, serviceId, photoId)).status).toBe(200);
  });

  it('el operador asignado no la ve con el servicio cancelado', async () => {
    const client = await login(UserRole.CLIENT);
    const assigned = await operator();
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);
    await acceptQuote(client, assigned, serviceId);

    const cancel = await client
      .patch(`/services/${serviceId}/status`)
      .send({ status: ServiceStatus.CANCELLED });
    expect(cancel.status).toBe(200);

    expect((await getPhoto(assigned, serviceId, photoId)).status).toBe(404);
    expect((await getPhoto(client, serviceId, photoId)).status).toBe(200);
  });

  it('el operador no la ve en una solicitud vencida', async () => {
    const client = await login(UserRole.CLIENT);
    const op = await operator();
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);
    await prisma.service.update({
      where: { id: serviceId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await getPhoto(op, serviceId, photoId)).status).toBe(404);
  });
});

describe('límite por usuario', () => {
  it('pasadas las subidas de la hora responde 429', async () => {
    const client = await login(UserRole.CLIENT);
    const first = await createService(client);
    const second = await createService(client);
    for (let i = 0; i < 3; i += 1) await uploadOk(client, first);
    for (let i = 0; i < 3; i += 1) {
      const photoId = await uploadOk(client, second);
      if (i < 2) {
        await client.delete(`/services/${second}/photos/${photoId}`);
      }
    }

    const res = await upload(client, second, await jpeg());
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('TOO_MANY_PHOTO_UPLOADS');

    const other = await login(UserRole.CLIENT);
    expect((await uploadOk(other, await createService(other))).length).toBe(36);
  });
});

describe('bucket caído', () => {
  it('al subir responde 503 y no deja registro', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    bucket.down = true;

    const res = await upload(client, serviceId, await jpeg());
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('PHOTO_STORAGE_UNAVAILABLE');
    expect(await prisma.servicePhoto.count()).toBe(0);
  });

  it('al entregar responde 503', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);
    bucket.down = true;

    const res = await getPhoto(client, serviceId, photoId);
    expect(res.status).toBe(503);
    expect(JSON.parse((res.body as Buffer).toString()).code).toBe(
      'PHOTO_STORAGE_UNAVAILABLE',
    );
  });

  it('al quitar, la foto deja de verse aunque el bucket falle', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);
    bucket.down = true;

    const res = await client.delete(`/services/${serviceId}/photos/${photoId}`);
    expect(res.status).toBe(204);
    expect(await prisma.servicePhoto.count()).toBe(0);
  });
});

describe('fotos en las vistas', () => {
  const NEARBY = '/services/nearby?lat=10.391&lng=-75.479&radiusKm=5';

  it('la vista previa y los cercanos indican qué fotos hay, en orden', async () => {
    const client = await login(UserRole.CLIENT);
    const op = await operator();
    const serviceId = await createService(client);
    const first = await uploadOk(client, serviceId);
    const second = await uploadOk(client, serviceId);

    const preview = await op.get(`/services/${serviceId}`);
    expect(preview.status).toBe(200);
    expect(preview.body.photos).toEqual([{ id: first }, { id: second }]);
    expect(preview.body).not.toHaveProperty('photoUrl');

    const nearby = await op.get(NEARBY);
    expect(nearby.status).toBe(200);
    expect(nearby.body).toHaveLength(1);
    expect(nearby.body[0].photos).toEqual([{ id: first }, { id: second }]);
  });

  it('una solicitud sin fotos trae la lista vacía en los cercanos', async () => {
    const client = await login(UserRole.CLIENT);
    const op = await operator();
    await createService(client);
    const nearby = await op.get(NEARBY);
    expect(nearby.body[0].photos).toEqual([]);
  });

  it('sin bucket, los cercanos y la vista previa no traen fotos', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    await uploadOk(client, serviceId);
    const op = await login(UserRole.OPERATOR, null);

    expect((await op.get(`/services/${serviceId}`)).body.photos).toEqual([]);
    expect((await op.get(NEARBY)).body[0].photos).toEqual([]);
  });

  it('el operador asignado las ve antes y después del pago, y no al cancelarse', async () => {
    const client = await login(UserRole.CLIENT);
    const assigned = await operator();
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);
    await acceptQuote(client, assigned, serviceId);

    const unpaid = await assigned.get(`/services/${serviceId}`);
    expect(unpaid.body.photos).toEqual([{ id: photoId }]);

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { serviceId },
    });
    await settleSimulatedPayment(payment.id, 'CONFIRMED');
    const paid = await assigned.get(`/services/${serviceId}`);
    expect(paid.body.photos).toEqual([{ id: photoId }]);

    const cancel = await assigned.post(`/services/${serviceId}/cancel`).send({
      expectedRefund: 'FULL',
    });
    expect(cancel.status).toBe(200);
    expect(cancel.body.photos).toEqual([]);
    const cancelled = await assigned.get(`/services/${serviceId}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.photos).toEqual([]);
  });
});

describe('bucket que no responde', () => {
  it('al subir responde 503 a tiempo y no deja registro', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    bucket.hanging = true;

    const started = Date.now();
    const res = await upload(client, serviceId, await jpeg());
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('PHOTO_STORAGE_UNAVAILABLE');
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(await prisma.servicePhoto.count()).toBe(0);
  }, 10_000);

  it('al entregar responde 503 a tiempo', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const photoId = await uploadOk(client, serviceId);
    bucket.hanging = true;

    const res = await getPhoto(client, serviceId, photoId);
    expect(res.status).toBe(503);
  }, 10_000);
});

function withDimensions(jpegBytes: Buffer, width: number, height: number) {
  const out = Buffer.from(jpegBytes);
  for (let i = 2; i < out.length - 9; i += 1) {
    if (out[i] === 0xff && out[i + 1]! >= 0xc0 && out[i + 1]! <= 0xc2) {
      out.writeUInt16BE(height, i + 5);
      out.writeUInt16BE(width, i + 7);
      return out;
    }
  }
  throw new Error('JPEG sin SOF');
}

describe('tamaño de la foto en píxeles', () => {
  it('admite una foto de 50 MP de cámara de celular', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const big = await sharp({
      create: { width: 8160, height: 6120, channels: 3, background: '#556' },
    })
      .jpeg({ quality: 50 })
      .toBuffer();

    const res = await upload(client, serviceId, big);
    expect(res.status).toBe(201);
    const [stored] = [...bucket.objects.values()];
    const meta = await sharp(stored!.body).metadata();
    expect(Math.max(meta.width!, meta.height!)).toBe(1600);
  }, 30_000);

  it('una foto de más de 64 MP responde 413 con su propio código', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const huge = withDimensions(await jpeg(), 9000, 8000);

    const res = await upload(client, serviceId, huge);
    expect(res.status).toBe(413);
    expect(res.body.code).toBe('PHOTO_TOO_MANY_PIXELS');
    expect(bucket.objects.size).toBe(0);
  });

  it('GIF y SVG con tipo de imagen responden 400', async () => {
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const gif = await sharp({
      create: { width: 4, height: 4, channels: 3, background: '#f00' },
    })
      .gif()
      .toBuffer();
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>',
    );
    for (const [body, type] of [
      [gif, 'image/gif'],
      [svg, 'image/svg+xml'],
    ] as const) {
      const res = await client
        .post(`/services/${serviceId}/photos`)
        .set('Content-Type', type)
        .send(body);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('INVALID_IMAGE');
    }
  });

  it('pedir una foto sin sesión responde 401', async () => {
    const res = await request(createApp({ photoStorage: storage })).get(
      '/services/x/photos/y',
    );
    expect(res.status).toBe(401);
  });
});
