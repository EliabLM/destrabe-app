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
});

afterAll(async () => {
  await truncateAll();
  await prisma.$disconnect();
});

import { createApp } from '../../src/app';
import { roundCoord } from '../../src/services/serviceAccess';

async function authenticateAs(phoneNumber: string, role: UserRole) {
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

async function seedClientProfile(phoneNumber: string) {
  const user = await prisma.user.create({ data: { phoneNumber } });
  return prisma.clientProfile.create({ data: { userId: user.id } });
}

const CLIENT_PHONE = '+573001234710';
const OPERATOR_PHONE = '+573001234711';
const SHOWN = { lat: 4.65, lng: -74.1 };
const METERS_PER_DEGREE = 111_000;
const STEP_METERS = 10;
const SWEEP_METERS = 150;

type Point = { lat: number; lng: number };
type Search = Point & { radiusKm: number };
type Agent = Awaited<ReturnType<typeof authenticateAs>>;

async function seedAt(points: Point[]) {
  const client = await seedClientProfile(CLIENT_PHONE);
  await prisma.service.createMany({
    data: points.map((p) => ({
      clientProfileId: client.id,
      type: ServiceType.BREAKDOWN,
      status: ServiceStatus.PENDING,
      originLat: p.lat,
      originLng: p.lng,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    })),
  });
}

function offsets() {
  const count = (2 * SWEEP_METERS) / STEP_METERS + 1;
  return Array.from(
    { length: count },
    (_, i) => i * STEP_METERS - SWEEP_METERS,
  );
}

function centersAround(point: Point, direction: Point): Search[] {
  const norm = Math.hypot(direction.lat, direction.lng);
  return offsets().map((offset) => {
    const degrees = (1000 + offset) / METERS_PER_DEGREE / norm;
    return {
      lat: point.lat + direction.lat * degrees,
      lng: point.lng + direction.lng * degrees,
      radiusKm: 1,
    };
  });
}

async function countPerSearch(operator: Agent, searches: Search[]) {
  const counts: number[] = [];
  for (const search of searches) {
    const res = await operator.get('/services/nearby').query(search);
    expect(res.status).toBe(200);
    counts.push(res.body.length);
  }
  return counts;
}

function expectAllOrNone(counts: number[], total: number) {
  expect([...new Set(counts)].sort((a, b) => a - b)).toEqual([0, total]);
}

const SAME_CELL = [
  { lat: 4.65049, lng: -74.09951 },
  { lat: 4.65049, lng: -74.10049 },
  { lat: 4.64951, lng: -74.09951 },
  { lat: 4.64951, lng: -74.10049 },
];

const DIRECTIONS: [string, Point][] = [
  ['norte', { lat: 1, lng: 0 }],
  ['sur', { lat: -1, lng: 0 }],
  ['oriente', { lat: 0, lng: 1 }],
  ['occidente', { lat: 0, lng: -1 }],
  ['nororiente', { lat: 1, lng: 1 }],
  ['suroccidente', { lat: -1, lng: -1 }],
];

describe('GET /services/nearby — no revela la ubicación exacta (#261)', () => {
  it.each(DIRECTIONS)(
    'mover el centro hacia el %s no separa solicitudes que se muestran iguales',
    async (_name, direction) => {
      await seedAt(SAME_CELL);
      const operator = await authenticateAs(OPERATOR_PHONE, UserRole.OPERATOR);

      const counts = await countPerSearch(
        operator,
        centersAround(SHOWN, direction),
      );

      expectAllOrNone(counts, SAME_CELL.length);
    },
  );

  it('cambiar el radio no separa solicitudes que se muestran iguales', async () => {
    await seedAt(SAME_CELL);
    const operator = await authenticateAs(OPERATOR_PHONE, UserRole.OPERATOR);
    const center = {
      lat: SHOWN.lat + 1200 / METERS_PER_DEGREE,
      lng: SHOWN.lng,
    };

    const counts = await countPerSearch(
      operator,
      offsets().map((offset) => ({
        ...center,
        radiusKm: (1200 + offset) / 1000,
      })),
    );

    expectAllOrNone(counts, SAME_CELL.length);
  });

  it.each([
    { lat: 4.6505, lng: -74.0995 },
    { lat: 4.6495, lng: -74.1005 },
    { lat: -4.2005, lng: -69.9405 },
  ])('el filtro redondea como la respuesta en $lat, $lng', async (point) => {
    const shown = { lat: roundCoord(point.lat), lng: roundCoord(point.lng) };
    await seedAt([point, shown]);
    const operator = await authenticateAs(OPERATOR_PHONE, UserRole.OPERATOR);

    const counts = await countPerSearch(operator, [
      ...centersAround(shown, { lat: 1, lng: 0 }),
      ...centersAround(shown, { lat: 0, lng: 1 }),
    ]);

    expectAllOrNone(counts, 2);
  });
});
