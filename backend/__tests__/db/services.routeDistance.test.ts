import { TERMS_VERSION } from '@destrabe/shared';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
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

import { createApp } from '../../src/app';
import { env } from '../../src/lib/env';
import { roundCoord } from '../../src/services/serviceAccess';
import { straightLineMeters } from '../../src/services/routeDistance';

const TOKEN = 'pk.prueba.firma';
const MAPBOX = 'https://api.mapbox.com/directions/v5/mapbox/driving/';
const realFetch = globalThis.fetch;
const originalToken = env.MAPBOX_ACCESS_TOKEN;

type Point = { lat: number; lng: number };

function pointsIn(url: string): [Point, Point] {
  const [a, b] = new URL(url).pathname
    .split('/')
    .at(-1)!
    .split(';')
    .map((pair) => pair.split(',').map(Number));
  return [
    { lng: a![0]!, lat: a![1]! },
    { lng: b![0]!, lat: b![1]! },
  ];
}

const fakeRoadMeters = ([a, b]: [Point, Point]) =>
  Math.round((Math.abs(a.lat - b.lat) + Math.abs(a.lng - b.lng)) * 1e6) + 0.4;

let mapbox: (url: string) => Promise<Response>;
const mapboxCalls: string[] = [];

const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (!url.startsWith(MAPBOX)) return realFetch(input, init);
  mapboxCalls.push(url);
  return mapbox(url);
});

const roadReply = async (url: string) =>
  new Response(
    JSON.stringify({
      code: 'Ok',
      routes: [{ distance: fakeRoadMeters(pointsIn(url)) }],
    }),
  );

beforeAll(async () => {
  await prisma.$connect();
  await truncateAll();
});

beforeEach(async () => {
  await truncateAll();
  capturedSendOtps.length = 0;
  sendOtpMock.mockClear();
  mapboxCalls.length = 0;
  mapbox = roadReply;
  env.MAPBOX_ACCESS_TOKEN = TOKEN;
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  env.MAPBOX_ACCESS_TOKEN = originalToken;
});

afterAll(async () => {
  await truncateAll();
  await prisma.$disconnect();
});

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

const CLIENT_PHONE = '+573001234920';
const OPERATOR_PHONE = '+573001234921';
const ORIGIN = { lat: 4.650_123, lng: -74.100_234 };
const DEST = { lat: 4.700_345, lng: -74.050_456 };
const rounded = (p: Point) => ({
  lat: roundCoord(p.lat),
  lng: roundCoord(p.lng),
});

type Agent = Awaited<ReturnType<typeof authenticateAs>>;

async function create(client: Agent, origin: Point = ORIGIN, dest = DEST) {
  const res = await client.post('/services').send({
    type: ServiceType.BREAKDOWN,
    originLat: origin.lat,
    originLng: origin.lng,
    destLat: dest.lat,
    destLng: dest.lng,
    vehicleType: 'CAR',
    vehicleDescription: 'Chevrolet Spark',
  });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

const stored = (id: string) =>
  prisma.service.findUniqueOrThrow({
    where: { id },
    select: { distanceMeters: true, distanceKind: true },
  });

describe('POST /services calcula la distancia una vez (#292)', () => {
  it('pide a Mapbox la ruta entre los puntos redondeados y la guarda', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);

    const id = await create(client);

    expect(mapboxCalls).toHaveLength(1);
    expect(pointsIn(mapboxCalls[0]!)).toEqual([rounded(ORIGIN), rounded(DEST)]);
    expect(await stored(id)).toEqual({
      distanceMeters: Math.round(
        fakeRoadMeters([rounded(ORIGIN), rounded(DEST)]),
      ),
      distanceKind: 'ROAD',
    });
  });

  it.each([
    ['responde con error', async () => new Response('x', { status: 500 })],
    [
      'tarda más de la cuenta',
      async () => {
        throw new DOMException('aborted', 'AbortError');
      },
    ],
  ])('si Mapbox %s guarda la línea recta', async (_caso, reply) => {
    mapbox = reply;
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);

    const id = await create(client);

    expect(await stored(id)).toEqual({
      distanceMeters: straightLineMeters(rounded(ORIGIN), rounded(DEST)),
      distanceKind: 'STRAIGHT_LINE',
    });
  });

  it('sin token no llama a Mapbox y guarda la línea recta', async () => {
    env.MAPBOX_ACCESS_TOKEN = undefined;
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);

    const id = await create(client);

    expect(mapboxCalls).toHaveLength(0);
    expect(await stored(id)).toMatchObject({ distanceKind: 'STRAIGHT_LINE' });
  });

  it('no deja una transacción abierta mientras espera a Mapbox', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    let openTransactions = -1;
    mapbox = async (url) => {
      const [row] = await prisma.$queryRaw<{ n: number }[]>`
        SELECT COUNT(*)::int AS n FROM pg_stat_activity
        WHERE datname = current_database()
          AND state LIKE 'idle in transaction%'`;
      openTransactions = row!.n;
      return roadReply(url);
    };

    await create(client);

    expect(openTransactions).toBe(0);
  });
});

describe('la vista previa del operador trae los kilómetros (#292)', () => {
  const NEAR = { lat: 4.65, lng: -74.1, radiusKm: 5 };
  const stable = ({
    id: _id,
    createdAt: _c,
    updatedAt: _u,
    expiresAt: _e,
    ...rest
  }: Record<string, unknown>) => rest;

  it('dos ubicaciones que se redondean igual dan la misma vista previa y distancia', async () => {
    const client = await authenticateAs(CLIENT_PHONE, UserRole.CLIENT);
    const first = await create(client, ORIGIN, DEST);
    const second = await create(
      client,
      { lat: ORIGIN.lat + 0.000_3, lng: ORIGIN.lng - 0.000_2 },
      { lat: DEST.lat - 0.000_3, lng: DEST.lng + 0.000_1 },
    );
    const operator = await authenticateAs(OPERATOR_PHONE, UserRole.OPERATOR);

    const nearby = await operator.get('/services/nearby').query(NEAR);
    const a = await operator.get(`/services/${first}`);
    const b = await operator.get(`/services/${second}`);

    expect(nearby.status).toBe(200);
    expect(nearby.body).toHaveLength(2);
    expect(stable(nearby.body[0])).toEqual(stable(nearby.body[1]));
    expect(stable(a.body)).toEqual(stable(b.body));
    expect(a.body).toMatchObject({
      distanceMeters: expect.any(Number),
      distanceKind: 'ROAD',
    });
    expect(nearby.body[0]).toMatchObject({
      distanceMeters: a.body.distanceMeters,
      distanceKind: 'ROAD',
    });
  });

  it('una solicitud anterior sin destino se muestra sin distancia', async () => {
    const user = await prisma.user.create({
      data: { phoneNumber: CLIENT_PHONE },
    });
    const profile = await prisma.clientProfile.create({
      data: { userId: user.id },
    });
    const old = await prisma.service.create({
      data: {
        clientProfileId: profile.id,
        type: ServiceType.BREAKDOWN,
        status: ServiceStatus.PENDING,
        originLat: NEAR.lat,
        originLng: NEAR.lng,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    const operator = await authenticateAs(OPERATOR_PHONE, UserRole.OPERATOR);

    const nearby = await operator.get('/services/nearby').query(NEAR);
    const detail = await operator.get(`/services/${old.id}`);

    expect(nearby.body[0]).toMatchObject({
      id: old.id,
      destLat: null,
      distanceMeters: null,
      distanceKind: null,
    });
    expect(detail.body).toMatchObject({
      distanceMeters: null,
      distanceKind: null,
    });
  });
});
