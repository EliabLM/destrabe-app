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
import { ServiceType, TERMS_VERSION, UserRole } from '@destrabe/shared';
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

async function profileIdOf(agent: Agent): Promise<string> {
  const me = await agent.get('/api/me');
  return me.body.operatorProfile.id;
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

function putPhoto(agent: Agent, body: Buffer) {
  return agent
    .put('/api/operator/photo')
    .set('Content-Type', 'image/jpeg')
    .send(body);
}

function getOperatorPhoto(agent: Agent, operatorId: string) {
  return agent
    .get(`/api/operators/${operatorId}/photo`)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });
}

async function quoteFrom(op: Agent, serviceId: string) {
  const res = await op
    .post(`/services/${serviceId}/quotes`)
    .send({ amount: 50000, estimatedMinutes: 20 });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

const objectKeys = () => [...bucket.objects.keys()];

describe('subir, cambiar y quitar', () => {
  it('el operador sube su foto y se ve como copia nueva sin EXIF', async () => {
    const op = await operator();
    const res = await putPhoto(op, await jpeg('#3060c0', true));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      hasPhoto: true,
      photoVersion: expect.any(String),
    });

    expect(objectKeys()).toHaveLength(1);
    expect(objectKeys()[0]).toMatch(/^operator-photos\//);
    const [stored] = [...bucket.objects.values()];
    expect((await sharp(stored!.body).metadata()).exif).toBeUndefined();
    expect((await op.get('/api/me')).body.operatorProfile.hasPhoto).toBe(true);
  });

  it('al cambiarla, el archivo anterior se borra del bucket', async () => {
    const op = await operator();
    await putPhoto(op, await jpeg('#111111'));
    const [first] = objectKeys();
    expect((await putPhoto(op, await jpeg('#eeeeee'))).status).toBe(200);

    expect(objectKeys()).toHaveLength(1);
    expect(objectKeys()[0]).not.toBe(first);
  });

  it('al quitarla, el archivo se borra y hasPhoto vuelve a falso', async () => {
    const op = await operator();
    await putPhoto(op, await jpeg());
    expect((await op.delete('/api/operator/photo')).status).toBe(204);
    expect(bucket.objects.size).toBe(0);
    expect((await op.get('/api/me')).body.operatorProfile.hasPhoto).toBe(false);
    expect((await op.delete('/api/operator/photo')).status).toBe(204);
  });

  it('si el bucket falla al borrar la anterior, queda en cola y se reintenta', async () => {
    const op = await operator();
    await putPhoto(op, await jpeg('#111111'));
    const [first] = objectKeys();
    bucket.failing.add(first!);
    expect((await putPhoto(op, await jpeg('#eeeeee'))).status).toBe(200);
    expect(await prisma.photoDeletion.count({ where: { key: first! } })).toBe(
      1,
    );

    bucket.failing.clear();
    await cleanUpPhotos({ storage });
    expect(objectKeys()).not.toContain(first);
    expect(await prisma.photoDeletion.count()).toBe(0);
  });

  it('rechaza lo que no es una imagen y no cambia la foto', async () => {
    const op = await operator();
    await putPhoto(op, await jpeg());
    const res = await putPhoto(op, Buffer.from('no soy foto'));
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_IMAGE');
    expect(bucket.objects.size).toBe(1);
  });

  it('rechaza más de 5 MB', async () => {
    const op = await operator();
    const res = await putPhoto(op, Buffer.alloc(5 * 1024 * 1024 + 1, 0xff));
    expect(res.status).toBe(413);
    expect(res.body.code).toBe('PHOTO_TOO_LARGE');
  });

  it('un cliente recibe 403 y sin sesión 401', async () => {
    const client = await login(UserRole.CLIENT);
    expect((await putPhoto(client, await jpeg())).status).toBe(403);
    const anon = request(createApp({ photoStorage: storage }));
    expect(
      (await anon.put('/api/operator/photo').send(await jpeg())).status,
    ).toBe(401);
  });

  it('sin bucket responde 503 y hasPhoto es falso aunque la fila tenga foto', async () => {
    const op = await login(UserRole.OPERATOR, null);
    const me = await op.get('/api/me');
    await prisma.operatorProfile.create({
      data: {
        userId: me.body.user.id,
        truckType: 'Grúa',
        licensePlate: 'ABC123',
      },
    });
    const res = await putPhoto(op, await jpeg());
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('PHOTOS_UNAVAILABLE');
    expect((await op.get('/api/me')).body.operatorProfile.hasPhoto).toBe(false);
  });

  it('un operador sin perfil recibe 404', async () => {
    const op = await login(UserRole.OPERATOR);
    expect((await putPhoto(op, await jpeg())).status).toBe(404);
  });
});

describe('quién la ve', () => {
  it('el dueño, el administrador y un cliente con cotización la ven', async () => {
    const op = await operator();
    const opId = await profileIdOf(op);
    await putPhoto(op, await jpeg());
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    await quoteFrom(op, serviceId);
    const admin = await login(UserRole.ADMIN);

    for (const viewer of [op, client, admin]) {
      const res = await getOperatorPhoto(viewer, opId);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toBe('image/jpeg');
      expect(res.headers['cache-control']).toBe('private, no-cache');
      const [stored] = [...bucket.objects.values()];
      expect(Buffer.compare(res.body as Buffer, stored!.body)).toBe(0);
    }
    const etag = (await getOperatorPhoto(client, opId)).headers.etag!;
    const again = await client
      .get(`/api/operators/${opId}/photo`)
      .set('If-None-Match', etag);
    expect(again.status).toBe(304);
  });

  it('un cliente con un servicio asignado a ese operador la ve', async () => {
    const op = await operator();
    const opId = await profileIdOf(op);
    await putPhoto(op, await jpeg());
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    await acceptQuote(client, op, serviceId);
    expect((await getOperatorPhoto(client, opId)).status).toBe(200);
  });

  it('un cliente sin relación, otro operador y un operador sin foto reciben 404', async () => {
    const op = await operator();
    const opId = await profileIdOf(op);
    await putPhoto(op, await jpeg());
    const stranger = await login(UserRole.CLIENT);
    const other = await operator();
    expect((await getOperatorPhoto(stranger, opId)).status).toBe(404);
    expect((await getOperatorPhoto(other, opId)).status).toBe(404);

    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    const noPhoto = await operator();
    await quoteFrom(noPhoto, serviceId);
    expect(
      (await getOperatorPhoto(client, await profileIdOf(noPhoto))).status,
    ).toBe(404);
    expect((await getOperatorPhoto(client, 'no-existe')).status).toBe(404);
  });

  it('sin bucket responde 404 aunque tenga permiso', async () => {
    const op = await operator();
    const opId = await profileIdOf(op);
    await putPhoto(op, await jpeg());
    const client = await login(UserRole.CLIENT, null);
    const serviceId = await createService(client);
    await quoteFrom(op, serviceId);
    expect((await getOperatorPhoto(client, opId)).status).toBe(404);
  });
});

describe('vistas', () => {
  it('la lista de cotizaciones trae hasPhoto, sin la placa ni el enlace', async () => {
    const withPhoto = await operator();
    await putPhoto(withPhoto, await jpeg());
    const without = await operator();
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    await quoteFrom(withPhoto, serviceId);
    await quoteFrom(without, serviceId);
    const withId = await profileIdOf(withPhoto);

    const res = await client.get(`/services/${serviceId}/quotes`);
    expect(res.status).toBe(200);
    const byOperator = new Map(
      res.body.map((q: { operatorProfileId: string; operator: object }) => [
        q.operatorProfileId,
        q.operator,
      ]),
    );
    expect(byOperator.get(withId)).toMatchObject({ hasPhoto: true });
    expect(
      [...byOperator.values()].filter(
        (o) => (o as { hasPhoto: boolean }).hasPhoto,
      ),
    ).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toContain('ABC123');
  });

  it('el servicio del cliente trae id y hasPhoto del operador, antes y después del pago', async () => {
    const op = await operator();
    const opId = await profileIdOf(op);
    await putPhoto(op, await jpeg());
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    await acceptQuote(client, op, serviceId);

    const before = await client.get(`/services/${serviceId}`);
    expect(before.body.operator).toEqual({
      id: opId,
      truckType: 'Grúa de plataforma',
      hasPhoto: true,
      photoVersion: expect.any(String),
    });

    await prisma.payment.updateMany({ data: { status: 'CONFIRMED' } });
    const after = await client.get(`/services/${serviceId}`);
    expect(after.body.operator).toMatchObject({
      id: opId,
      hasPhoto: true,
      licensePlate: 'ABC123',
    });
  });

  it('el perfil ya no recibe ni devuelve el enlace', async () => {
    const op = await login(UserRole.OPERATOR);
    const res = await op.post('/api/operator/profile').send({
      truckType: 'Grúa',
      licensePlate: 'ABC123',
      vehicleTypes: ['CAR'],
      photoUrl: 'https://example.com/g.jpg',
    });
    expect(res.status).toBe(201);
    expect(res.body).not.toHaveProperty('photoUrl');
    expect(res.body).not.toHaveProperty('photoKey');
    expect(res.body.hasPhoto).toBe(false);
    const row = await prisma.operatorProfile.findFirstOrThrow();
    expect(row.photoUrl).toBeNull();
    const me = await op.get('/api/me');
    expect(me.body.operatorProfile).not.toHaveProperty('photoUrl');
    expect(me.body.operatorProfile).not.toHaveProperty('photoKey');
    const loc = await op
      .patch('/api/operator/location')
      .send({ lastLatitude: 10.39, lastLongitude: -75.48 });
    expect(loc.body).not.toHaveProperty('photoKey');
  });
});

describe('cuenta eliminada y limpieza', () => {
  it('eliminar la cuenta del operador borra su foto del bucket', async () => {
    const op = await operator();
    await putPhoto(op, await jpeg());
    expect((await op.delete('/api/me')).status).toBe(204);
    await cleanUpPhotos({ storage });
    expect(bucket.objects.size).toBe(0);
  });

  it('el barrido borra un archivo de operador sin registro, no el registrado', async () => {
    const op = await operator();
    await putPhoto(op, await jpeg());
    const [kept] = objectKeys();
    bucket.objects.set('operator-photos/ajeno/huerfano.jpg', {
      body: await jpeg(),
      contentType: 'image/jpeg',
      lastModified: new Date(Date.now() - 3 * 60 * 60 * 1000),
    });
    await cleanUpPhotos({ storage });
    expect(objectKeys()).toEqual([kept]);
  });
});

describe('versión de la foto y respuestas del perfil', () => {
  const versionOf = async (agent: Agent) =>
    (await agent.get('/api/me')).body.operatorProfile.photoVersion;

  it('cada foto trae una versión nueva, sin exponer la clave', async () => {
    const op = await operator();
    expect(await versionOf(op)).toBeNull();

    const first = await putPhoto(op, await jpeg('#111111'));
    expect(first.body.photoVersion).toEqual(expect.any(String));
    expect(await versionOf(op)).toBe(first.body.photoVersion);
    expect(first.body.photoVersion).not.toContain('operator-photos');

    const second = await putPhoto(op, await jpeg('#eeeeee'));
    expect(second.body.photoVersion).not.toBe(first.body.photoVersion);

    await op.delete('/api/operator/photo');
    expect(await versionOf(op)).toBeNull();
  });

  it('la cotización y el servicio del cliente traen la misma versión', async () => {
    const op = await operator();
    const version = (await putPhoto(op, await jpeg())).body.photoVersion;
    const client = await login(UserRole.CLIENT);
    const serviceId = await createService(client);
    await quoteFrom(op, serviceId);

    const quotes = await client.get(`/services/${serviceId}/quotes`);
    expect(version).toEqual(expect.any(String));
    expect(quotes.body[0].operator.photoVersion).toBe(version);
  });

  it('PATCH /api/operator/profile no devuelve photoKey ni photoUrl', async () => {
    const op = await operator();
    await putPhoto(op, await jpeg());
    const res = await op
      .patch('/api/operator/profile')
      .send({ vehicleTypes: ['CAR'] });
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('photoKey');
    expect(res.body).not.toHaveProperty('photoUrl');
    expect(res.body.hasPhoto).toBe(true);
    expect(res.body.photoVersion).toEqual(expect.any(String));
  });
});

describe('límite por hora y salvaguarda', () => {
  it('la séptima foto en una hora responde 429 y no sube nada', async () => {
    const op = await operator();
    for (let i = 0; i < 6; i += 1) {
      expect((await putPhoto(op, await jpeg())).status).toBe(200);
    }
    const res = await putPhoto(op, await jpeg());
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('TOO_MANY_PHOTO_UPLOADS');
    expect(bucket.objects.size).toBe(1);
  });

  it('con más de 20 archivos de operador sin registro no borra ninguno y lo dice con la carpeta', async () => {
    captured.clear();
    const old = new Date(Date.now() - 3 * 60 * 60 * 1000);
    for (let i = 0; i < 21; i += 1) {
      bucket.objects.set(`operator-photos/huerfano/${i}.jpg`, {
        body: Buffer.from('x'),
        contentType: 'image/jpeg',
        lastModified: old,
      });
    }
    await cleanUpPhotos({ storage });

    expect(bucket.objects.size).toBe(21);
    expect(captured.entries()).toContainEqual(
      expect.objectContaining({
        level: 50,
        event: 'photo_orphan_guard',
        prefix: 'operator-photos/',
        orphans: 21,
      }),
    );
  });
});
