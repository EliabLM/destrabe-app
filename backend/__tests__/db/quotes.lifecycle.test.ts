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
  'SmsSendLog',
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

async function authenticateAs(
  phoneNumber: string,
  role: UserRole = UserRole.CLIENT,
) {
  const agent = request.agent(createApp());
  await agent.post('/api/auth/phone-number/send-otp').send({ phoneNumber });
  const code = capturedSendOtps.at(-1)!.code;
  const verifyRes = await agent
    .post('/api/auth/phone-number/verify')
    .send({ acceptedTermsVersion: TERMS_VERSION, phoneNumber, code });
  expect(verifyRes.status).toBeLessThan(300);

  if (role !== UserRole.CLIENT) {
    await prisma.user.update({
      where: { phoneNumber },
      data: { role },
    });
  }
  return agent;
}

async function authenticateOperatorWithProfile(phone: string) {
  const agent = await authenticateAs(phone, UserRole.OPERATOR);
  const user = await prisma.user.findUnique({ where: { phoneNumber: phone } });
  await prisma.operatorProfile.create({
    data: {
      userId: user!.id,
      truckType: 'Grua mediana',
      licensePlate: 'ABC123',
      available: true,
    },
  });
  return agent;
}

async function createPendingService(phone: string) {
  const client = await authenticateAs(phone, UserRole.CLIENT);
  const res = await client.post('/services').send({
    vehicleType: 'CAR',
    vehicleDescription: 'Chevrolet Spark',
    type: ServiceType.BREAKDOWN,
    originLat: 4.65,
    originLng: -74.1,
    destLat: 4.7,
    destLng: -74.05,
  });
  expect(res.status).toBe(201);
  return { client, serviceId: res.body.id as string };
}

const CLIENT_PHONE = '+573005000001';
const OPERATOR_PHONE = '+573005000002';
const OPERATOR2_PHONE = '+573005000003';
const CLIENT2_PHONE = '+573005000004';

describe('POST /services/:id/quotes (REQ-001/007)', () => {
  it('operador con perfil cotiza sobre PENDING → 201 + service QUOTED', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);

    const res = await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20, note: 'Llego pronto' });

    expect(res.status).toBe(201);
    expect(res.body.id).toEqual(expect.any(String));
    expect(res.body.amount).toBe(50000);

    const svc = await prisma.service.findUnique({ where: { id: serviceId } });
    expect(svc!.status).toBe(ServiceStatus.QUOTED);
  });

  it('segunda quote sobre QUOTED no transiciona (permanece QUOTED)', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const op1 = await authenticateOperatorWithProfile(OPERATOR_PHONE);
    const op2 = await authenticateOperatorWithProfile(OPERATOR2_PHONE);

    await op1
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });
    const res2 = await op2
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 55000, estimatedMinutes: 20 });

    expect(res2.status).toBe(201);
    const svc = await prisma.service.findUnique({ where: { id: serviceId } });
    expect(svc!.status).toBe(ServiceStatus.QUOTED);
  });

  it('una segunda cotización del mismo operador reemplaza la primera (DCC-08)', async () => {
    const { client, serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);

    const first = await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 30, note: 'Primera' });
    expect(first.status).toBe(201);

    const second = await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 55000, estimatedMinutes: 20 });
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({
      id: first.body.id,
      amount: 55000,
      estimatedMinutes: 20,
      note: null,
    });

    const quotes = await prisma.quote.findMany({ where: { serviceId } });
    expect(quotes).toHaveLength(1);
    expect(quotes[0]!.amount).toBe(55000);

    const accept = await client
      .post(`/quotes/${first.body.id}/accept`)
      .send({ expectedAmount: 55000 });
    expect(accept.status).toBe(200);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { serviceId },
    });
    expect(payment).toMatchObject({
      amount: 55000,
      commission: 5500,
      operatorAmount: 49500,
    });
  });

  it('la BD impide dos cotizaciones del mismo operador en un servicio', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    await authenticateOperatorWithProfile(OPERATOR_PHONE);
    const op = await prisma.operatorProfile.findFirstOrThrow();
    await prisma.quote.create({
      data: { serviceId, operatorProfileId: op.id, amount: 50000 },
    });
    await expect(
      prisma.quote.create({
        data: { serviceId, operatorProfileId: op.id, amount: 40000 },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('dos cotizaciones simultáneas del mismo operador dejan una sola', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);

    const results = await Promise.all([
      operator
        .post(`/services/${serviceId}/quotes`)
        .send({ amount: 50000, estimatedMinutes: 20 }),
      operator
        .post(`/services/${serviceId}/quotes`)
        .send({ amount: 60000, estimatedMinutes: 20 }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(await prisma.quote.count({ where: { serviceId } })).toBe(1);
  });

  it('409 OPERATOR_NOT_AVAILABLE si el operador no está disponible', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);
    await prisma.operatorProfile.updateMany({ data: { available: false } });

    const res = await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('OPERATOR_NOT_AVAILABLE');
    expect(await prisma.quote.count()).toBe(0);
  });

  it('400 si el importe es decimal o está fuera de rango', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);

    for (const amount of [50000.5, 9999, 2000001]) {
      const res = await operator
        .post(`/services/${serviceId}/quotes`)
        .send({ amount, estimatedMinutes: 20 });
      expect(res.status).toBe(400);
    }
    expect(await prisma.quote.count()).toBe(0);
  });

  it('#244: exige el tiempo de llegada entre 5 y 120 minutos', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);
    const quote = (estimatedMinutes?: number) =>
      operator
        .post(`/services/${serviceId}/quotes`)
        .send({ amount: 50000, estimatedMinutes });

    for (const minutes of [undefined, 4, 121]) {
      expect((await quote(minutes)).status).toBe(400);
    }
    expect(await prisma.quote.count()).toBe(0);

    expect((await quote(5)).status).toBe(201);
    expect((await quote(120)).status).toBe(200);
    expect(await prisma.quote.findFirstOrThrow()).toMatchObject({
      estimatedMinutes: 120,
    });
  });

  it('422 si el operador no tiene OperatorProfile', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateAs(OPERATOR_PHONE, UserRole.OPERATOR);

    const res = await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('OPERATOR_PROFILE_REQUIRED');
  });

  it('409 si el service está ACTIVE (no acepta quotes)', async () => {
    const { client, serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);

    const quoteRes = await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });
    await client
      .post(`/quotes/${quoteRes.body.id}/accept`)
      .send({ expectedAmount: 50000 });

    const op2 = await authenticateOperatorWithProfile(OPERATOR2_PHONE);
    const res = await op2
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 60000, estimatedMinutes: 20 });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
  });

  it('403 si el rol no es OPERATOR', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const client2 = await authenticateAs(CLIENT2_PHONE, UserRole.CLIENT);

    const res = await client2
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });

    expect(res.status).toBe(403);
  });

  it('401 sin autenticación', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const res = await request(createApp())
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });
    expect(res.status).toBe(401);
  });
});

describe('GET /services/:id/quotes (REQ-002)', () => {
  it('dueño ve todas las quotes con datos del operador', async () => {
    const { client, serviceId } = await createPendingService(CLIENT_PHONE);
    const op1 = await authenticateOperatorWithProfile(OPERATOR_PHONE);
    const op2 = await authenticateOperatorWithProfile(OPERATOR2_PHONE);

    await op1
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });
    await op2
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 55000, estimatedMinutes: 20 });

    const res = await client.get(`/services/${serviceId}/quotes`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].operator).toBeDefined();
    expect(res.body[0].operator.truckType).toBeDefined();
    expect(res.body[0].operator).not.toHaveProperty('licensePlate');
    expect(res.body[0].operator.rating).toBeDefined();
  });

  it('operador ve solo sus propias quotes', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const op1 = await authenticateOperatorWithProfile(OPERATOR_PHONE);
    const op2 = await authenticateOperatorWithProfile(OPERATOR2_PHONE);

    await op1
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });
    await op2
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 55000, estimatedMinutes: 20 });

    const res = await op1.get(`/services/${serviceId}/quotes`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].amount).toBe(50000);
  });

  it('cliente ajeno → 404', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const client2 = await authenticateAs(CLIENT2_PHONE, UserRole.CLIENT);

    const res = await client2.get(`/services/${serviceId}/quotes`);
    expect(res.status).toBe(404);
  });
});

describe('POST /quotes/:id/accept (REQ-003/006)', () => {
  it('dueño acepta quote → por confirmar + acceptedQuoteId + Payment stub', async () => {
    const { client, serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);
    const quoteRes = await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });

    const res = await client
      .post(`/quotes/${quoteRes.body.id}/accept`)
      .send({ expectedAmount: 50000 });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe(ServiceStatus.AWAITING_PAYMENT);
    expect(res.body.acceptedQuoteId).toBe(quoteRes.body.id);
    const quote = await prisma.quote.findUniqueOrThrow({
      where: { id: quoteRes.body.id },
    });
    expect(res.body.assignedOperatorProfileId).toBe(quote.operatorProfileId);

    const payment = await prisma.payment.findUnique({
      where: { serviceId },
    });
    expect(payment).not.toBeNull();
    expect(payment!.amount).toBe(50000);
    expect(payment!.commission).toBe(5000);
    expect(payment!.operatorAmount).toBe(45000);
    expect(payment!.status).toBe('PENDING');
  });

  it('#240: acepta una cotización guardada por debajo del mínimo', async () => {
    const { client, serviceId } = await createPendingService(CLIENT_PHONE);
    await authenticateOperatorWithProfile(OPERATOR_PHONE);
    const op = await prisma.operatorProfile.findFirstOrThrow();
    const legacy = await prisma.quote.create({
      data: { serviceId, operatorProfileId: op.id, amount: 30000 },
    });
    await prisma.service.update({
      where: { id: serviceId },
      data: { status: ServiceStatus.QUOTED },
    });

    const list = await client.get(`/services/${serviceId}/quotes`);
    expect(list.status).toBe(200);
    expect(list.body[0].amount).toBe(30000);

    const res = await client
      .post(`/quotes/${legacy.id}/accept`)
      .send({ expectedAmount: 30000 });

    expect(res.status).toBe(200);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { serviceId },
    });
    expect(payment.amount).toBe(30000);
  });

  it.each([null, 1, 1440])(
    '#244: acepta una cotización anterior con %s minutos de llegada',
    async (estimatedMinutes) => {
      const { client, serviceId } = await createPendingService(CLIENT_PHONE);
      await authenticateOperatorWithProfile(OPERATOR_PHONE);
      const op = await prisma.operatorProfile.findFirstOrThrow();
      const previous = await prisma.quote.create({
        data: {
          serviceId,
          operatorProfileId: op.id,
          amount: 50000,
          estimatedMinutes,
        },
      });
      await prisma.service.update({
        where: { id: serviceId },
        data: { status: ServiceStatus.QUOTED },
      });

      const list = await client.get(`/services/${serviceId}/quotes`);
      expect(list.status).toBe(200);
      expect(list.body[0].estimatedMinutes).toBe(estimatedMinutes);

      const res = await client
        .post(`/quotes/${previous.id}/accept`)
        .send({ expectedAmount: 50000 });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe(ServiceStatus.AWAITING_PAYMENT);
    },
  );

  it('#62: importe distinto del guardado → 409 QUOTE_CHANGED, sin pago', async () => {
    const { client, serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);
    const quoteRes = await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });
    await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 80000, estimatedMinutes: 20 });

    const res = await client
      .post(`/quotes/${quoteRes.body.id}/accept`)
      .send({ expectedAmount: 50000 });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('QUOTE_CHANGED');
    expect(res.body.amount).toBe(80000);
    expect(await prisma.payment.count({ where: { serviceId } })).toBe(0);
    const service = await prisma.service.findUniqueOrThrow({
      where: { id: serviceId },
    });
    expect(service.status).toBe(ServiceStatus.QUOTED);
    expect(service.acceptedQuoteId).toBeNull();

    const retry = await client
      .post(`/quotes/${quoteRes.body.id}/accept`)
      .send({ expectedAmount: 80000 });
    expect(retry.status).toBe(200);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { serviceId },
    });
    expect(payment.amount).toBe(80000);
  });

  it('doble accept → 409 ALREADY_ACCEPTED', async () => {
    const { client, serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);
    const quoteRes = await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });

    await client
      .post(`/quotes/${quoteRes.body.id}/accept`)
      .send({ expectedAmount: 50000 });
    const res = await client
      .post(`/quotes/${quoteRes.body.id}/accept`)
      .send({ expectedAmount: 50000 });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ALREADY_ACCEPTED');
  });

  it('no-dueño → 403', async () => {
    const { serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);
    const quoteRes = await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 50000, estimatedMinutes: 20 });

    const client2 = await authenticateAs(CLIENT2_PHONE, UserRole.CLIENT);
    const res = await client2
      .post(`/quotes/${quoteRes.body.id}/accept`)
      .send({ expectedAmount: 50000 });

    expect(res.status).toBe(403);
  });
});

describe('GET /quotes/estimate (#137)', () => {
  it('coincide con el operatorAmount del Payment al aceptar', async () => {
    const { client, serviceId } = await createPendingService(CLIENT_PHONE);
    const operator = await authenticateOperatorWithProfile(OPERATOR_PHONE);

    const estimate = await operator.get('/quotes/estimate?amount=95001');
    expect(estimate.status).toBe(200);
    const quote = await operator
      .post(`/services/${serviceId}/quotes`)
      .send({ amount: 95001, estimatedMinutes: 20 });
    const accepted = await client
      .post(`/quotes/${quote.body.id}/accept`)
      .send({ expectedAmount: 95001 });
    expect(accepted.status).toBe(200);

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { serviceId },
    });
    expect(estimate.body).toEqual({
      amount: payment.amount,
      commission: payment.commission,
      operatorAmount: payment.operatorAmount,
    });
  });
});
