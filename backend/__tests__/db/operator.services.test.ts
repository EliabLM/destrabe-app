import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { prisma, resetDb } from './helpers';
import { createApp } from '../../src/app';
import {
  configFlagStore,
  setFeatureFlagStore,
} from '../../src/lib/featureFlags';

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

const app = createApp();
const PATH = '/api/operator/services';
const get = (id: string, query = '') =>
  request(app).get(`${PATH}${query}`).set('Authorization', `Bearer ${id}`);
const ids = (body: { items: { id: string }[] }) =>
  body.items.map((item) => item.id);

beforeEach(async () => {
  setFeatureFlagStore(configFlagStore({ serviciosOperador: { mode: 'all' } }));
  await resetDb();
});
afterAll(async () => {
  setFeatureFlagStore(configFlagStore({}));
  await resetDb();
  await prisma.$disconnect();
});

async function seed() {
  await prisma.user.createMany({
    data: [
      { id: 'client-1', name: 'Ana', phoneNumber: '+573000000200' },
      { id: 'op-a', phoneNumber: '+573000000201', role: 'OPERATOR' },
      { id: 'op-b', phoneNumber: '+573000000202', role: 'OPERATOR' },
    ],
  });
  const client = await prisma.clientProfile.create({
    data: { userId: 'client-1' },
  });
  const opA = await prisma.operatorProfile.create({
    data: { userId: 'op-a', truckType: 'grua', licensePlate: 'AAA111' },
  });
  await prisma.operatorProfile.create({
    data: { userId: 'op-b', truckType: 'grua', licensePlate: 'BBB222' },
  });
  const base = {
    clientProfileId: client.id,
    type: 'BREAKDOWN' as const,
    originLat: 4.6,
    originLng: -74.1,
    expiresAt: new Date('2026-11-16T12:00:00.000Z'),
  };
  const createdAt = new Date('2026-11-15T12:00:00.000Z');
  await prisma.service.create({
    data: {
      ...base,
      id: 'svc-active',
      status: 'ACTIVE',
      assignedOperatorProfileId: opA.id,
      createdAt,
      payment: {
        create: {
          amount: 120000,
          commission: 12000,
          operatorAmount: 108000,
          status: 'CONFIRMED',
        },
      },
    },
  });
  await prisma.service.create({
    data: {
      ...base,
      id: 'svc-awaiting',
      status: 'AWAITING_PAYMENT',
      originAddress: 'Calle 9 # 8-7',
      assignedOperatorProfileId: opA.id,
      createdAt,
      payment: {
        create: { amount: 120000, commission: 12000, operatorAmount: 108000 },
      },
    },
  });
  for (const id of ['svc-done-1', 'svc-done-2']) {
    await prisma.service.create({
      data: {
        ...base,
        id,
        status: 'COMPLETED',
        assignedOperatorProfileId: opA.id,
        createdAt,
      },
    });
  }
  await prisma.service.create({
    data: { ...base, id: 'svc-open', status: 'PENDING', createdAt },
  });
}

describe('GET /api/operator/services / Postgres real', () => {
  it('el operador A ve su servicio ACTIVE con cliente y pago; B no lo ve', async () => {
    await seed();
    const a = await get('op-a', '?status=ACTIVE');
    expect(a.status).toBe(200);
    expect(a.body.items).toEqual([
      expect.objectContaining({
        id: 'svc-active',
        status: 'ACTIVE',
        client: { name: 'Ana', phoneNumber: '+573000000200' },
        payment: { status: 'CONFIRMED', amount: 120000 },
      }),
    ]);
    const b = await get('op-b');
    expect(b.status).toBe(200);
    expect(b.body).toEqual({ items: [], nextCursor: null });
  });

  it('un servicio por confirmar sale sin los datos del cliente', async () => {
    await seed();
    const res = await get('op-a', '');
    const awaiting = res.body.items.find(
      (item: { id: string }) => item.id === 'svc-awaiting',
    );
    expect(awaiting).toMatchObject({
      status: 'AWAITING_PAYMENT',
      originAddress: null,
      destAddress: null,
      originLat: 4.6,
      client: { name: null, phoneNumber: null },
      payment: { status: 'PENDING', amount: 120000 },
    });
    expect(JSON.stringify(awaiting)).not.toMatch(/Ana|3000000200|Calle 9/);
  });

  it('un cliente recibe 403 y sin sesión 401', async () => {
    expect((await request(app).get(PATH)).status).toBe(401);
    expect((await get('client-1')).status).toBe(403);
  });

  it('filtra por estado y recorre las páginas una sola vez', async () => {
    await seed();
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const res = await get(
        'op-a',
        `?status=COMPLETED&limit=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      );
      expect(res.status).toBe(200);
      seen.push(...ids(res.body));
      cursor = res.body.nextCursor;
    } while (cursor);
    expect(seen).toEqual(['svc-done-2', 'svc-done-1']);
    expect(ids((await get('op-a')).body)).toEqual([
      'svc-done-2',
      'svc-done-1',
      'svc-awaiting',
      'svc-active',
    ]);
  });
});
