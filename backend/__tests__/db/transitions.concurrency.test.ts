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
import {
  ServiceStatus,
  ServiceType,
  TERMS_VERSION,
  UserRole,
} from '@destrabe/shared';

/**
 * #23 (DCC-16) — transiciones de estado atómicas con BD real.
 *
 * Las peticiones se lanzan a la vez con `Promise.all`. El orden en que
 * Postgres las serializa cambia de una ejecución a otra, así que cada prueba
 * comprueba el invariante (nunca un estado incoherente) y no quién gana. Las
 * carreras se repiten `ROUNDS` veces para que aparezcan los dos órdenes.
 *
 * Requiere Postgres+PostGIS (`npm run db:up`); en la CI corre en el job
 * «Contratos DB».
 */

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
vi.mock('../../src/lib/notifications', () => ({ notifyClient: vi.fn() }));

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
import {
  configFlagStore,
  setFeatureFlagStore,
} from '../../src/lib/featureFlags';
import { expireOverdueServices } from '../../src/jobs/serviceExpiry.job';

const originalGateway = env.PAYMENT_GATEWAY;

beforeAll(async () => {
  await prisma.$connect();
  await truncateAll();
});

beforeEach(async () => {
  await truncateAll();
  capturedSendOtps.length = 0;
  sendOtpMock.mockClear();
  env.PAYMENT_GATEWAY = 'stub';
  setFeatureFlagStore(
    configFlagStore({
      pagoSimulado: { mode: 'all' },
      reintentoPago: { mode: 'all' },
    }),
  );
});

afterAll(async () => {
  env.PAYMENT_GATEWAY = originalGateway;
  setFeatureFlagStore(configFlagStore({}));
  await truncateAll();
  await prisma.$disconnect();
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

const ROUNDS = 5;

type Agent = ReturnType<typeof request.agent>;

async function authenticateAs(phoneNumber: string, role: UserRole) {
  const agent = request.agent(createApp());
  const sendRes = await agent
    .post('/api/auth/phone-number/send-otp')
    .send({ phoneNumber });
  expect(sendRes.status, JSON.stringify(sendRes.body)).toBeLessThan(300);
  const code = capturedSendOtps.at(-1)!.code;
  const verifyRes = await agent
    .post('/api/auth/phone-number/verify')
    .send({ acceptedTermsVersion: TERMS_VERSION, phoneNumber, code });
  expect(
    verifyRes.status,
    JSON.stringify({ code, body: verifyRes.body }),
  ).toBeLessThan(300);
  if (role !== UserRole.CLIENT) {
    await prisma.user.update({ where: { phoneNumber }, data: { role } });
  }
  return agent;
}

async function authenticateOperator(phone: string, plate: string) {
  const agent = await authenticateAs(phone, UserRole.OPERATOR);
  const user = await prisma.user.findUniqueOrThrow({
    where: { phoneNumber: phone },
  });
  await prisma.operatorProfile.create({
    data: {
      userId: user.id,
      truckType: 'Grua mediana',
      licensePlate: plate,
      available: true,
    },
  });
  return agent;
}

interface Actors {
  client: Agent;
  operatorA: Agent;
  operatorB: Agent;
}

/** Cliente y dos operadores con sesión, una vez por prueba. */
async function actors(): Promise<Actors> {
  return {
    client: await authenticateAs('+573009230001', UserRole.CLIENT),
    operatorA: await authenticateOperator('+573009230002', 'AAA111'),
    operatorB: await authenticateOperator('+573009230003', 'BBB222'),
  };
}

async function createService(client: Agent): Promise<string> {
  const res = await client.post('/services').send({
    type: ServiceType.BREAKDOWN,
    originLat: 4.65,
    originLng: -74.1,
  });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

async function quote(operator: Agent, serviceId: string, amount = 50000) {
  const res = await operator
    .post(`/services/${serviceId}/quotes`)
    .send({ amount });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

/** Servicio QUOTED con una cotización del operador A. */
async function quotedService(a: Actors) {
  const serviceId = await createService(a.client);
  const quoteId = await quote(a.operatorA, serviceId);
  return { serviceId, quoteId };
}

/** Servicio ACTIVE con pago PENDING. */
async function activeService(a: Actors) {
  const { serviceId, quoteId } = await quotedService(a);
  const res = await a.client
    .post(`/quotes/${quoteId}/accept`)
    .send({ expectedAmount: 50000 });
  expect(res.status).toBe(200);
  const payment = await prisma.payment.findUniqueOrThrow({
    where: { serviceId },
  });
  return { serviceId, paymentId: payment.id };
}

const statuses = (responses: { status: number }[]) =>
  responses.map((r) => r.status).sort();

// ─── PATCH /services/:id/status ──────────────────────────────────────────────

describe('#23: cambio de estado del servicio contra otras transiciones', () => {
  it('cancelar y aceptar a la vez no deja CANCELLED con cotización aceptada', async () => {
    // Sin `reintentoPago`: cancelar un ACTIVE (#81) haría legal que la
    // cancelación llegue después de aceptar.
    setFeatureFlagStore(configFlagStore({}));
    const a = await actors();
    for (let round = 0; round < ROUNDS; round++) {
      const { serviceId, quoteId } = await quotedService(a);

      const [cancel, accept] = await Promise.all([
        a.client
          .patch(`/services/${serviceId}/status`)
          .send({ status: ServiceStatus.CANCELLED }),
        a.client
          .post(`/quotes/${quoteId}/accept`)
          .send({ expectedAmount: 50000 }),
      ]);

      expect(statuses([cancel, accept])).toEqual([200, 409]);
      const service = await prisma.service.findUniqueOrThrow({
        where: { id: serviceId },
        include: { payment: true },
      });
      if (service.status === ServiceStatus.CANCELLED) {
        expect(cancel.status).toBe(200);
        expect(service.acceptedQuoteId).toBeNull();
        expect(service.payment).toBeNull();
      } else {
        expect(service.status).toBe(ServiceStatus.ACTIVE);
        expect(accept.status).toBe(200);
        expect(service.payment?.status).toBe('PENDING');
      }
    }
  });

  it('cancelar un ACTIVE y aprobar su pago a la vez nunca deja CANCELLED con pago CONFIRMED', async () => {
    const a = await actors();
    for (let round = 0; round < ROUNDS; round++) {
      const { serviceId, paymentId } = await activeService(a);

      const [cancel, approve] = await Promise.all([
        a.client
          .patch(`/services/${serviceId}/status`)
          .send({ status: ServiceStatus.CANCELLED }),
        a.client
          .post(`/payments/${paymentId}/simulate`)
          .send({ result: 'approved' }),
      ]);

      expect(statuses([cancel, approve])).toEqual([200, 409]);
      const service = await prisma.service.findUniqueOrThrow({
        where: { id: serviceId },
        include: { payment: true },
      });
      if (service.status === ServiceStatus.CANCELLED) {
        expect(service.payment?.status).toBe('FAILED');
      } else {
        expect(service.status).toBe(ServiceStatus.ACTIVE);
        expect(service.payment?.status).toBe('CONFIRMED');
      }
    }
  });

  it('dos cancelaciones simultáneas: una 200 y la otra 409', async () => {
    const a = await actors();
    const serviceId = await createService(a.client);
    const cancel = () =>
      a.client
        .patch(`/services/${serviceId}/status`)
        .send({ status: ServiceStatus.CANCELLED });

    const results = await Promise.all([cancel(), cancel()]);

    expect(statuses(results)).toEqual([200, 409]);
  });
});

// ─── Cotizar y aceptar contra la expiración ──────────────────────────────────

/** Vence el servicio sin barrerlo: sigue PENDING/QUOTED. */
async function expire(serviceId: string) {
  await prisma.service.update({
    where: { id: serviceId },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
}

describe('#23: cotizar y aceptar contra la expiración', () => {
  it('dos aceptaciones simultáneas de cotizaciones distintas: una gana y la otra 409', async () => {
    const a = await actors();
    for (let round = 0; round < ROUNDS; round++) {
      const serviceId = await createService(a.client);
      const quoteA = await quote(a.operatorA, serviceId, 50000);
      const quoteB = await quote(a.operatorB, serviceId, 60000);

      const [resA, resB] = await Promise.all([
        a.client
          .post(`/quotes/${quoteA}/accept`)
          .send({ expectedAmount: 50000 }),
        a.client
          .post(`/quotes/${quoteB}/accept`)
          .send({ expectedAmount: 60000 }),
      ]);

      expect(statuses([resA, resB])).toEqual([200, 409]);
      const winner = resA.status === 200 ? quoteA : quoteB;
      const service = await prisma.service.findUniqueOrThrow({
        where: { id: serviceId },
        include: { payment: true },
      });
      expect(service.status).toBe(ServiceStatus.ACTIVE);
      expect(service.acceptedQuoteId).toBe(winner);
      expect(service.payment?.amount).toBe(winner === quoteA ? 50000 : 60000);
      expect(await prisma.payment.count({ where: { serviceId } })).toBe(1);
    }
  });

  it('#62: reemplazar la cotización y aceptarla a la vez nunca cobra un importe no visto', async () => {
    const a = await actors();
    for (let round = 0; round < ROUNDS; round++) {
      const { serviceId, quoteId } = await quotedService(a);

      const [accept] = await Promise.all([
        a.client
          .post(`/quotes/${quoteId}/accept`)
          .send({ expectedAmount: 50000 }),
        a.operatorA
          .post(`/services/${serviceId}/quotes`)
          .send({ amount: 80000 }),
      ]);

      const payment = await prisma.payment.findUnique({ where: { serviceId } });
      if (accept.status === 200) {
        expect(payment?.amount).toBe(50000);
      } else {
        expect(accept.status).toBe(409);
        expect(accept.body.code).toBe('QUOTE_CHANGED');
        expect(accept.body.amount).toBe(80000);
        expect(payment).toBeNull();
      }
    }
  });

  it('expiración y aceptación simultáneas no dejan un CANCELLED con cotización aceptada', async () => {
    const a = await actors();
    for (let round = 0; round < ROUNDS; round++) {
      const { serviceId, quoteId } = await quotedService(a);
      await expire(serviceId);

      const [accept] = await Promise.all([
        a.client
          .post(`/quotes/${quoteId}/accept`)
          .send({ expectedAmount: 50000 }),
        expireOverdueServices(),
      ]);

      expect(accept.status).toBe(409);
      const service = await prisma.service.findUniqueOrThrow({
        where: { id: serviceId },
        include: { payment: true },
      });
      expect(service.status).toBe(ServiceStatus.CANCELLED);
      expect(service.acceptedQuoteId).toBeNull();
      expect(service.payment).toBeNull();
    }
  });

  it('aceptar un QUOTED vencido sin barrer → 409 SERVICE_EXPIRED y no cambia', async () => {
    const a = await actors();
    const { serviceId, quoteId } = await quotedService(a);
    await expire(serviceId);

    const res = await a.client
      .post(`/quotes/${quoteId}/accept`)
      .send({ expectedAmount: 50000 });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SERVICE_EXPIRED');
    const service = await prisma.service.findUniqueOrThrow({
      where: { id: serviceId },
      include: { payment: true },
    });
    expect(service.status).toBe(ServiceStatus.QUOTED);
    expect(service.acceptedQuoteId).toBeNull();
    expect(service.payment).toBeNull();
  });

  it('cotizar un PENDING vencido sin barrer → 409 SERVICE_EXPIRED y no cambia', async () => {
    const a = await actors();
    const serviceId = await createService(a.client);
    await expire(serviceId);

    const res = await a.operatorA
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000 });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SERVICE_EXPIRED');
    const service = await prisma.service.findUniqueOrThrow({
      where: { id: serviceId },
    });
    expect(service.status).toBe(ServiceStatus.PENDING);
    expect(await prisma.quote.count({ where: { serviceId } })).toBe(0);
  });
});

// ─── Confirmación de pago (webhook y simulación) ─────────────────────────────

describe('#23: confirmaciones de pago simultáneas', () => {
  it('dos simulaciones de aprobación: un solo cambio de estado', async () => {
    const a = await actors();
    for (let round = 0; round < ROUNDS; round++) {
      const { paymentId } = await activeService(a);
      const approve = () =>
        a.client
          .post(`/payments/${paymentId}/simulate`)
          .send({ result: 'approved' });

      const results = await Promise.all([approve(), approve()]);

      expect(statuses(results)).toEqual([200, 409]);
      const payment = await prisma.payment.findUniqueOrThrow({
        where: { id: paymentId },
      });
      expect(payment.status).toBe('CONFIRMED');
    }
  });

  it('aprobar y rechazar a la vez: gana uno y el pago queda en su estado', async () => {
    const a = await actors();
    for (let round = 0; round < ROUNDS; round++) {
      const { paymentId } = await activeService(a);
      const simulate = (result: 'approved' | 'rejected') =>
        a.client.post(`/payments/${paymentId}/simulate`).send({ result });

      const [approved, rejected] = await Promise.all([
        simulate('approved'),
        simulate('rejected'),
      ]);

      expect(statuses([approved, rejected])).toEqual([200, 409]);
      const payment = await prisma.payment.findUniqueOrThrow({
        where: { id: paymentId },
      });
      expect(payment.status).toBe(
        approved.status === 200 ? 'CONFIRMED' : 'FAILED',
      );
    }
  });

  it('dos webhooks de confirmación simultáneos: el pago queda CONFIRMED y los dos 200', async () => {
    const a = await actors();
    for (let round = 0; round < ROUNDS; round++) {
      const { paymentId } = await activeService(a);
      expect((await a.client.post(`/payments/${paymentId}/init`)).status).toBe(
        200,
      );
      const webhook = () =>
        request(createApp())
          .post('/payments/webhook')
          .set('x-webhook-token', 'test-webhook-token')
          .send({ paymentId, status: 'CONFIRMED' });

      // El webhook es idempotente: el que llega tarde no cambia nada y
      // responde el estado actual.
      const results = await Promise.all([webhook(), webhook()]);

      expect(results.map((r) => r.status)).toEqual([200, 200]);
      expect(results.map((r) => r.body.status)).toEqual([
        'CONFIRMED',
        'CONFIRMED',
      ]);
      const payment = await prisma.payment.findUniqueOrThrow({
        where: { id: paymentId },
      });
      expect(payment.status).toBe('CONFIRMED');
    }
  });
});
