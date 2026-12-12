import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { prisma, resetDb } from './helpers';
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

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function holdRow(lock: (tx: Tx) => Promise<unknown>) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  let locked!: () => void;
  const isLocked = new Promise<void>((resolve) => (locked = resolve));
  const done = prisma.$transaction(
    async (tx) => {
      await lock(tx);
      locked();
      await released;
    },
    { timeout: 20000 },
  );
  await isLocked;
  return async () => {
    release();
    await done;
  };
}

async function blockedQueries() {
  const [row] = await prisma.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock'`;
  return row!.count;
}

async function race(userId: string, release: () => Promise<void>) {
  let deletion: ReturnType<typeof deleteMe>;
  let acceptance: ReturnType<typeof accept>;
  try {
    deletion = deleteMe(userId);
    await vi.waitFor(async () => expect(await blockedQueries()).toBe(1));
    let settled = false;
    acceptance = accept().finally(() => (settled = true));
    await vi.waitFor(async () =>
      expect(settled || (await blockedQueries()) === 2).toBe(true),
    );
  } finally {
    await release();
  }
  return Promise.all([deletion, acceptance]);
}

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

    const [deletion, acceptance] = await race('client-1', release);

    const service = await quotedService();
    if (deletion.status === 409) {
      expect(await deletedAt('client-1')).toBeNull();
      expect(acceptance.status).toBe(200);
      expect(service.status).toBe('ACTIVE');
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

    const [deletion, acceptance] = await race('op-a', release);

    const service = await quotedService();
    if (deletion.status === 409) {
      expect(await deletedAt('op-a')).toBeNull();
      expect(acceptance.status).toBe(200);
      expect(service.status).toBe('ACTIVE');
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
