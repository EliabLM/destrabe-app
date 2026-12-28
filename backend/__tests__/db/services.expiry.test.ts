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
import type { Prisma } from '@prisma/client';
import request from 'supertest';
import { createPrismaClient } from '../../src/lib/prisma';
import { ServiceStatus, ServiceType, UserRole } from '@destrabe/shared';

process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://destrabe:destrabe@localhost:5432/destrabe_db';

const { capturedSendOtps, sendOtpMock, notifyClientMock } = vi.hoisted(() => ({
  capturedSendOtps: [] as { phoneNumber: string; code: string }[],
  sendOtpMock: vi.fn(async (phoneNumber: string, code: string) => {
    capturedSendOtps.push({ phoneNumber, code });
  }),
  notifyClientMock: vi.fn(),
}));
vi.mock('../../src/lib/plivo', () => ({ sendOtp: sendOtpMock }));
vi.mock('../../src/lib/notifications', () => ({
  notifyClient: notifyClientMock,
}));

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
  await truncateAll();
  capturedSendOtps.length = 0;
  sendOtpMock.mockClear();
  notifyClientMock.mockClear();
});

afterAll(async () => {
  await truncateAll();
  await prisma.$disconnect();
});

import { createApp } from '../../src/app';
import { shownOriginWithin } from '../../src/services/nearbyFilter';
import { expireOverdueServices } from '../../src/jobs/serviceExpiry.job';

type Agent = ReturnType<typeof request.agent>;

const CLIENT_PHONE = '+573001110001';
const OPERATOR_A_PHONE = '+573001110002';
const OPERATOR_B_PHONE = '+573001110003';
const OPEN_ORIGIN_INDEX = 'Service_open_origin_geog_idx';
const ORIGIN = { lat: 10.391049, lng: -75.479426 };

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

let seq = 0;
async function seedService(status: ServiceStatus, expiresInMs: number) {
  seq += 1;
  const user = await prisma.user.create({
    data: { phoneNumber: `+5730099${String(seq).padStart(5, '0')}` },
  });
  const client = await prisma.clientProfile.create({
    data: { userId: user.id },
  });
  return prisma.service.create({
    data: {
      clientProfileId: client.id,
      type: ServiceType.BREAKDOWN,
      status,
      originLat: ORIGIN.lat,
      originLng: ORIGIN.lng,
      expiresAt: new Date(Date.now() + expiresInMs),
    },
  });
}

async function seedManyServices(open: number, closed: number) {
  const user = await prisma.user.create({
    data: { phoneNumber: '+573009800001' },
  });
  const client = await prisma.clientProfile.create({
    data: { userId: user.id },
  });
  await prisma.service.createMany({
    data: Array.from({ length: open + closed }, (_, i) => ({
      clientProfileId: client.id,
      type: ServiceType.BREAKDOWN,
      status: i < open ? ServiceStatus.PENDING : ServiceStatus.COMPLETED,
      originLat: ORIGIN.lat + (i % 50) * 0.0001,
      originLng: ORIGIN.lng,
      expiresAt: new Date(Date.now() + 15 * 60_000),
    })),
  });
}

async function explainNearby(tx: Prisma.TransactionClient) {
  const plan = await tx.$queryRaw<Array<{ 'QUERY PLAN': string }>>`
    EXPLAIN
    SELECT s.id FROM "Service" s
    WHERE ${shownOriginWithin(ORIGIN, 5000)}
      AND s.status IN ('PENDING'::"ServiceStatus", 'QUOTED'::"ServiceStatus")
      AND s."expiresAt" > NOW()
  `;
  return plan.map((row) => row['QUERY PLAN']).join('\n');
}

async function explainWithoutOtherIndexes(tx: Prisma.TransactionClient) {
  const others = await tx.$queryRaw<Array<{ name: string }>>`
    SELECT indexrelid::regclass::text AS name FROM pg_index
    WHERE indrelid = '"Service"'::regclass
      AND NOT indisprimary
      AND indexrelid IS DISTINCT FROM to_regclass(${`"${OPEN_ORIGIN_INDEX}"`})
  `;
  await tx.$executeRawUnsafe('SAVEPOINT all_indexes');
  for (const { name } of others) {
    await tx.$executeRawUnsafe(`DROP INDEX ${name}`);
  }
  const plan = await explainNearby(tx);
  await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT all_indexes');
  return plan;
}

async function statusOf(id: string) {
  const s = await prisma.service.findUniqueOrThrow({ where: { id } });
  return s.status;
}

describe('DCC-07 — expireOverdueServices', () => {
  it('cancela PENDING y QUOTED vencidos; repetir no duplica notificaciones', async () => {
    const pending = await seedService(ServiceStatus.PENDING, -60_000);
    const quoted = await seedService(ServiceStatus.QUOTED, -60_000);
    const fresh = await seedService(ServiceStatus.PENDING, 15 * 60_000);
    const active = await seedService(ServiceStatus.ACTIVE, -60_000);

    expect(await expireOverdueServices()).toBe(2);

    expect(await statusOf(pending.id)).toBe(ServiceStatus.CANCELLED);
    expect(await statusOf(quoted.id)).toBe(ServiceStatus.CANCELLED);
    expect(await statusOf(fresh.id)).toBe(ServiceStatus.PENDING);
    expect(await statusOf(active.id)).toBe(ServiceStatus.ACTIVE);
    expect(notifyClientMock).toHaveBeenCalledTimes(2);
    expect(notifyClientMock).toHaveBeenCalledWith(
      { id: pending.id, clientProfileId: pending.clientProfileId },
      'expired',
    );
    expect(notifyClientMock).toHaveBeenCalledWith(
      { id: quoted.id, clientProfileId: quoted.clientProfileId },
      'expired',
    );

    expect(await expireOverdueServices()).toBe(0);
    expect(notifyClientMock).toHaveBeenCalledTimes(2);
  });

  it('dos barridos simultáneos notifican cada servicio una sola vez', async () => {
    const ids = [];
    for (let i = 0; i < 5; i++) {
      ids.push((await seedService(ServiceStatus.PENDING, -60_000)).id);
    }

    const counts = await Promise.all([
      expireOverdueServices(),
      expireOverdueServices(),
    ]);

    expect(counts[0] + counts[1]).toBe(5);
    expect(notifyClientMock).toHaveBeenCalledTimes(5);
    const notified = notifyClientMock.mock.calls.map(([s]) => s.id).sort();
    expect(notified).toEqual([...ids].sort());
  });
});

describe('DCC-07 — /services/nearby con varias ofertas', () => {
  const near = { lat: ORIGIN.lat, lng: ORIGIN.lng, radiusKm: 5 };

  it('B ve el servicio cotizado por A con quoteCount = 1; A no lo ve repetido', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const a = await operatorWithProfile(OPERATOR_A_PHONE);
    const b = await operatorWithProfile(OPERATOR_B_PHONE);
    const created = await client.post('/services').send({
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      type: ServiceType.BREAKDOWN,
      originLat: ORIGIN.lat,
      originLng: ORIGIN.lng,
      destLat: 4.7,
      destLng: -74.05,
    });
    expect(created.status).toBe(201);
    const serviceId = created.body.id as string;

    const before = await b.agent.get('/services/nearby').query(near);
    expect(before.body).toHaveLength(1);
    expect(before.body[0].quoteCount).toBe(0);

    const quote = await a.agent
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });
    expect(quote.status).toBe(201);

    const forB = await b.agent.get('/services/nearby').query(near);
    expect(forB.status).toBe(200);
    expect(forB.body).toHaveLength(1);
    expect(forB.body[0]).toMatchObject({
      id: serviceId,
      status: ServiceStatus.QUOTED,
      quoteCount: 1,
    });

    const forA = await a.agent.get('/services/nearby').query(near);
    expect(forA.status).toBe(200);
    expect(forA.body).toHaveLength(0);
  });

  it('no muestra servicios QUOTED vencidos aunque el barrido no haya pasado', async () => {
    const b = await operatorWithProfile(OPERATOR_B_PHONE);
    await seedService(ServiceStatus.QUOTED, -1_000);

    const res = await b.agent.get('/services/nearby').query(near);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(0);
  });

  it.each([
    { open: 0, closed: 0, analyze: false },
    { open: 0, closed: 0, analyze: true },
    { open: 1, closed: 0, analyze: false },
    { open: 1, closed: 0, analyze: true },
    { open: 5, closed: 1000, analyze: false },
    { open: 5, closed: 1000, analyze: true },
    { open: 1000, closed: 5, analyze: false },
    { open: 1000, closed: 5, analyze: true },
  ])(
    'la consulta puede usar el índice parcial con $open abiertos, $closed cerrados y ANALYZE $analyze',
    async ({ open, closed, analyze }) => {
      await seedManyServices(open, closed);
      const plan = await prisma.$transaction(async (tx) => {
        if (analyze) await tx.$executeRawUnsafe('ANALYZE "Service"');
        await tx.$executeRawUnsafe('SET LOCAL enable_seqscan = off');
        return explainWithoutOtherIndexes(tx);
      });
      expect(plan).toContain(OPEN_ORIGIN_INDEX);
    },
  );

  it('el índice parcial cubre solo los servicios PENDING y QUOTED', async () => {
    const [index] = await prisma.$queryRaw<Array<{ predicate: string }>>`
      SELECT pg_get_expr(indpred, indrelid) AS predicate FROM pg_index
      WHERE indexrelid = to_regclass(${`"${OPEN_ORIGIN_INDEX}"`})
    `;
    expect(index?.predicate).toBe(
      `(status = ANY (ARRAY['PENDING'::"ServiceStatus", 'QUOTED'::"ServiceStatus"]))`,
    );
  });
});
