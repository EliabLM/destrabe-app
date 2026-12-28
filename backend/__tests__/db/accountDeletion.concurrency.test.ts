import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { prisma, resetDb } from './helpers';
import { holdRow, race } from './race';
import { createApp } from '../../src/app';

vi.mock('../../src/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(
        async ({ headers }: { headers: { authorization?: string } }) => {
          const id = headers.authorization?.replace('Bearer ', '');
          return id
            ? {
                user: {
                  id,
                  role: id.startsWith('op-') ? 'OPERATOR' : 'CLIENT',
                },
              }
            : null;
        },
      ),
    },
  },
  authHandler: vi.fn((_req, _res, next) => next()),
}));
vi.mock('../../src/lib/notifications', () => ({ notifyClient: vi.fn() }));

const app = createApp();

beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

const deleteMe = (id: string) =>
  request(app)
    .delete('/api/me')
    .set('Authorization', `Bearer ${id}`)
    .then((res) => res);

const accept = () =>
  request(app)
    .post('/quotes/quote-1/accept')
    .set('Authorization', 'Bearer client-1')
    .send({ expectedAmount: 50000 })
    .then((res) => res);

async function seed() {
  await prisma.user.createMany({
    data: [
      { id: 'client-1', phoneNumber: '+573000000300' },
      { id: 'op-a', phoneNumber: '+573000000301', role: 'OPERATOR' },
    ],
  });
  const client = await prisma.clientProfile.create({
    data: { userId: 'client-1' },
  });
  const operator = await prisma.operatorProfile.create({
    data: { userId: 'op-a', truckType: 'grua', licensePlate: 'AAA111' },
  });
  const base = {
    clientProfileId: client.id,
    type: 'BREAKDOWN' as const,
    originLat: 4.65,
    originLng: -74.1,
    description: 'No enciende',
    expiresAt: new Date(Date.now() + 3600000),
  };
  await prisma.service.create({
    data: { ...base, id: 'svc-pending', status: 'PENDING' },
  });
  await prisma.service.create({
    data: { ...base, id: 'svc-quoted', status: 'QUOTED' },
  });
  await prisma.quote.create({
    data: {
      id: 'quote-1',
      serviceId: 'svc-quoted',
      operatorProfileId: operator.id,
      amount: 50000,
    },
  });
  return { operatorProfileId: operator.id };
}

type Response = Awaited<ReturnType<typeof deleteMe>>;

const quotedService = () =>
  prisma.service.findUniqueOrThrow({
    where: { id: 'svc-quoted' },
    include: { payment: true },
  });

const deletedAt = async (id: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { id } })).deletedAt;

describe('#190: eliminar la cuenta a la vez que se acepta una cotización', () => {
  it('cliente: 409 y cuenta intacta, o servicio cancelado y sin datos', async () => {
    await seed();
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "Service" WHERE id = 'svc-pending' FOR UPDATE`,
    );

    const [deletion, acceptance] = await race(
      () => deleteMe('client-1'),
      accept,
      release,
    );

    const service = await quotedService();
    if (deletion.status === 409) {
      expect(await deletedAt('client-1')).toBeNull();
      expect(acceptance.status).toBe(200);
      expect(service.status).toBe('AWAITING_PAYMENT');
    } else {
      expect(deletion.status).toBe(204);
      expect(acceptance.status).toBe(409);
      expect(service).toMatchObject({
        status: 'CANCELLED',
        originLat: 0,
        originLng: 0,
        description: null,
        acceptedQuoteId: null,
        payment: null,
      });
    }
  });

  it('operador: 409 y cuenta intacta, o la aceptación se rechaza', async () => {
    const { operatorProfileId } = await seed();
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "OperatorProfile" WHERE id = ${operatorProfileId} FOR NO KEY UPDATE`,
    );

    const [deletion, acceptance] = await race(
      () => deleteMe('op-a'),
      accept,
      release,
    );

    const service = await quotedService();
    if (deletion.status === 409) {
      expect(await deletedAt('op-a')).toBeNull();
      expect(acceptance.status).toBe(200);
      expect(service.status).toBe('AWAITING_PAYMENT');
    } else {
      expect(deletion.status).toBe(204);
      expect(acceptance.status).toBe(409);
      expect(service).toMatchObject({
        status: 'QUOTED',
        assignedOperatorProfileId: null,
        payment: null,
      });
    }
  });

  it('no deja aceptar la cotización de un operador ya eliminado', async () => {
    await seed();
    expect((await deleteMe('op-a')).status).toBe(204);

    const res = await accept();

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
    expect(await quotedService()).toMatchObject({
      status: 'QUOTED',
      assignedOperatorProfileId: null,
      payment: null,
    });
  });
});

const createRequest = () =>
  request(app)
    .post('/services')
    .set('Authorization', 'Bearer client-1')
    .send({
      type: 'BREAKDOWN',
      originLat: 4.65,
      originLng: -74.1,
      destLat: 4.7,
      destLng: -74.05,
      description: 'Llanta pinchada',
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
    })
    .then((res) => res);

async function expectNoDataLeft(creation: Response) {
  const created = await prisma.service.findMany({
    where: { id: { notIn: ['svc-pending', 'svc-quoted'] } },
  });
  if (creation.status === 409) {
    expect(created).toEqual([]);
  } else {
    expect(creation.status).toBe(201);
    expect(created).toMatchObject([
      { status: 'CANCELLED', originLat: 0, originLng: 0, description: null },
    ]);
  }
}

describe('#202: eliminar la cuenta a la vez que se crea una solicitud', () => {
  it('con el borrado en curso: la solicitud se rechaza o queda sin datos', async () => {
    await seed();
    await prisma.session.create({
      data: {
        id: 'session-1',
        token: 'token-1',
        userId: 'client-1',
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "Session" WHERE id = 'session-1' FOR UPDATE`,
    );

    const [deletion, creation] = await race(
      () => deleteMe('client-1'),
      createRequest,
      release,
    );

    expect(deletion.status).toBe(204);
    await expectNoDataLeft(creation);
  });

  it('con la creación en curso: la solicitud se rechaza o queda sin datos', async () => {
    await seed();
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "ClientProfile" WHERE "userId" = 'client-1' FOR UPDATE`,
    );

    const [creation, deletion] = await race(
      createRequest,
      () => deleteMe('client-1'),
      release,
    );

    expect(deletion.status).toBe(204);
    await expectNoDataLeft(creation);
  });

  it('no deja crear una solicitud en una cuenta ya eliminada', async () => {
    await seed();
    expect((await deleteMe('client-1')).status).toBe(204);

    const res = await createRequest();

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
    await expectNoDataLeft(res);
  });
});

const createProfile = () =>
  request(app)
    .post('/api/operator/profile')
    .set('Authorization', 'Bearer op-b')
    .send({
      truckType: 'grua',
      licensePlate: 'BBB222',
      vehicleTypes: ['CAR'],
      photoUrl: 'https://example.com/grua.jpg',
      available: true,
      lastLatitude: 4.65,
      lastLongitude: -74.1,
    })
    .then((res) => res);

const updateLocation = () =>
  request(app)
    .patch('/api/operator/location')
    .set('Authorization', 'Bearer op-a')
    .send({ lastLatitude: 4.7, lastLongitude: -74.05, available: true })
    .then((res) => res);

const cleanProfile = {
  available: false,
  lastLatitude: null,
  lastLongitude: null,
  lastSeenAt: null,
  photoUrl: null,
  licensePlate: 'ELIMINADO',
};

const profileOf = (userId: string) =>
  prisma.operatorProfile.findUnique({ where: { userId } });

async function seedNewOperator() {
  await prisma.user.create({
    data: { id: 'op-b', phoneNumber: '+573000000302', role: 'OPERATOR' },
  });
}

async function holdSessionOf(userId: string) {
  await prisma.session.create({
    data: {
      id: 'session-1',
      token: 'token-1',
      userId,
      expiresAt: new Date(Date.now() + 3600000),
    },
  });
  return holdRow(
    (tx) =>
      tx.$queryRaw`SELECT id FROM "Session" WHERE id = 'session-1' FOR UPDATE`,
  );
}

async function expectNoProfileData(creation: Response) {
  const profile = await profileOf('op-b');
  if (creation.status === 409) {
    expect(profile).toBeNull();
  } else {
    expect(creation.status).toBe(201);
    expect(profile).toMatchObject(cleanProfile);
  }
}

async function expectCleanLocation(update: Response) {
  expect([200, 409]).toContain(update.status);
  expect(await profileOf('op-a')).toMatchObject(cleanProfile);
}

describe('#204: eliminar la cuenta a la vez que se escribe el perfil de operador', () => {
  it('crear el perfil con el borrado en curso: se rechaza o queda limpio', async () => {
    await seed();
    await seedNewOperator();
    const release = await holdSessionOf('op-b');

    const [deletion, creation] = await race(
      () => deleteMe('op-b'),
      createProfile,
      release,
    );

    expect(deletion.status).toBe(204);
    await expectNoProfileData(creation);
  });

  it('borrar con la creación del perfil en curso: se rechaza o queda limpio', async () => {
    await seed();
    await seedNewOperator();
    const release = await holdRow(
      (tx) => tx.$executeRaw`LOCK TABLE "OperatorProfile" IN SHARE MODE`,
    );

    const [creation, deletion] = await race(
      createProfile,
      () => deleteMe('op-b'),
      release,
    );

    expect(deletion.status).toBe(204);
    await expectNoProfileData(creation);
  });

  it('actualizar la ubicación con el borrado en curso: el perfil queda limpio', async () => {
    await seed();
    const release = await holdSessionOf('op-a');

    const [deletion, update] = await race(
      () => deleteMe('op-a'),
      updateLocation,
      release,
    );

    expect(deletion.status).toBe(204);
    await expectCleanLocation(update);
  });

  it('borrar con la ubicación actualizándose: el perfil queda limpio', async () => {
    const { operatorProfileId } = await seed();
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "OperatorProfile" WHERE id = ${operatorProfileId} FOR NO KEY UPDATE`,
    );

    const [update, deletion] = await race(
      updateLocation,
      () => deleteMe('op-a'),
      release,
    );

    expect(deletion.status).toBe(204);
    await expectCleanLocation(update);
  });

  it('no deja crear el perfil en una cuenta ya eliminada', async () => {
    await seedNewOperator();
    expect((await deleteMe('op-b')).status).toBe(204);

    const res = await createProfile();

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
    expect(await profileOf('op-b')).toBeNull();
  });

  it('no deja actualizar la ubicación de una cuenta ya eliminada', async () => {
    await seed();
    expect((await deleteMe('op-a')).status).toBe(204);

    const res = await updateLocation();

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
    expect(await profileOf('op-a')).toMatchObject(cleanProfile);
  });
});

describe('#204: eliminar la cuenta a la vez que el operador cotiza', () => {
  it('la cotización se rechaza o queda creada antes del borrado', async () => {
    const { operatorProfileId } = await seed();
    await prisma.operatorProfile.update({
      where: { id: operatorProfileId },
      data: { available: true },
    });
    const release = await holdRow(
      (tx) =>
        tx.$queryRaw`SELECT id FROM "Service" WHERE id = 'svc-pending' FOR UPDATE`,
    );

    const [quotation, deletion] = await race(
      () =>
        request(app)
          .post('/services/svc-pending/quotes')
          .set('Authorization', 'Bearer op-a')
          .send({
            amount: 60000,
            estimatedMinutes: 10,
            note: 'Llego en diez minutos',
          })
          .then((res) => res),
      () => deleteMe('op-a'),
      release,
    );

    expect(deletion.status).toBe(204);
    const quote = await prisma.quote.findFirst({
      where: { serviceId: 'svc-pending' },
    });
    if (quotation.status === 409) {
      expect(quote).toBeNull();
    } else {
      expect(quotation.status).toBe(201);
      expect(quote!.createdAt.getTime()).toBeLessThanOrEqual(
        (await deletedAt('op-a'))!.getTime(),
      );
    }
  });
});
