import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { Prisma } from '@prisma/client';
import { createApp } from '../src/app';

const m = vi.hoisted(() => ({
  session: vi.fn(),
  serviceFindUnique: vi.fn(),
  serviceUpdate: vi.fn(),
  operatorFindUnique: vi.fn(),
  quoteFindUnique: vi.fn(),
  quoteFindMany: vi.fn(),
  quoteCreate: vi.fn(),
  quoteUpdate: vi.fn(),
  txQuoteFindUnique: vi.fn(),
  txQuoteFindUniqueOrThrow: vi.fn(),
  txServiceUpdateMany: vi.fn(),
  txServiceFindUniqueOrThrow: vi.fn(),
  queryRaw: vi.fn(),
  paymentCreate: vi.fn(),
  transaction: vi.fn(),
  notifyClient: vi.fn(),
}));

vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession: m.session } },
  authHandler: vi.fn((_req, _res, next) => next()),
}));
vi.mock('../src/lib/prisma', () => ({
  prisma: {
    service: { findUnique: m.serviceFindUnique, update: m.serviceUpdate },
    operatorProfile: { findUnique: m.operatorFindUnique },
    quote: {
      findUnique: m.quoteFindUnique,
      findMany: m.quoteFindMany,
      create: m.quoteCreate,
    },
    payment: { upsert: m.paymentCreate },
    $transaction: m.transaction,
  },
}));
vi.mock('../src/lib/notifications', () => ({ notifyClient: m.notifyClient }));

const as = (id: string, role: string) =>
  m.session.mockResolvedValue({ user: { id, role } });

const service = (status = 'PENDING') => ({
  id: 'svc-1',
  status,
  client: { id: 'cp-1', userId: 'client-user' },
});

beforeEach(() => {
  vi.resetAllMocks();
  m.queryRaw.mockResolvedValue([]);
  m.transaction.mockImplementation(async (fn) =>
    fn({
      $queryRaw: m.queryRaw,
      quote: {
        create: m.quoteCreate,
        update: m.quoteUpdate,
        findUnique: m.txQuoteFindUnique,
        findUniqueOrThrow: m.txQuoteFindUniqueOrThrow,
      },
      service: {
        update: m.serviceUpdate,
        updateMany: m.txServiceUpdateMany,
        findUniqueOrThrow: m.txServiceFindUniqueOrThrow,
      },
      payment: { upsert: m.paymentCreate },
    }),
  );
});

const ALL_VEHICLES = ['MOTORCYCLE', 'CAR', 'PICKUP_SUV', 'VAN', 'TRUCK_BUS'];
const operator = (available = true) => ({
  id: 'op-a',
  available,
  vehicleTypes: ALL_VEHICLES,
});

describe('POST /services/:id/quotes', () => {
  const post = () =>
    request(createApp())
      .post('/services/svc-1/quotes')
      .send({ amount: 50000, estimatedMinutes: 20 });

  it('404 si el servicio no existe', async () => {
    as('op-user', 'OPERATOR');
    m.serviceFindUnique.mockResolvedValue(null);
    expect((await post()).status).toBe(404);
  });

  it('409 si el servicio no admite cotizaciones', async () => {
    as('op-user', 'OPERATOR');
    m.serviceFindUnique.mockResolvedValue(service('ACTIVE'));
    expect((await post()).status).toBe(409);
  });

  it('422 sin perfil de operador', async () => {
    as('op-user', 'OPERATOR');
    m.serviceFindUnique.mockResolvedValue(service());
    m.operatorFindUnique.mockResolvedValue(null);
    expect((await post()).status).toBe(422);
  });

  it('400 si el importe es decimal, texto o está fuera de rango', async () => {
    as('op-user', 'OPERATOR');
    for (const amount of [50000.5, '50000', 49999, 9999, 2000001, 0, -10000]) {
      const res = await request(createApp())
        .post('/services/svc-1/quotes')
        .send({ amount, estimatedMinutes: 20 });
      expect(res.status).toBe(400);
    }
    expect(m.serviceFindUnique).not.toHaveBeenCalled();
  });

  it('#244: 400 si falta el tiempo de llegada o está fuera de rango', async () => {
    as('op-user', 'OPERATOR');
    for (const estimatedMinutes of [undefined, null, '20', 20.5, 0, 4, 121]) {
      const res = await request(createApp())
        .post('/services/svc-1/quotes')
        .send({ amount: 50000, estimatedMinutes });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }
    expect(m.serviceFindUnique).not.toHaveBeenCalled();
  });

  it('409 OPERATOR_NOT_AVAILABLE si el operador no está disponible', async () => {
    as('op-user', 'OPERATOR');
    m.serviceFindUnique.mockResolvedValue(service());
    m.operatorFindUnique.mockResolvedValue(operator(false));
    const res = await post();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('OPERATOR_NOT_AVAILABLE');
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it('201 en PENDING: crea y pasa a QUOTED; en QUOTED no transiciona', async () => {
    as('op-user', 'OPERATOR');
    m.operatorFindUnique.mockResolvedValue(operator());
    m.txQuoteFindUnique.mockResolvedValue(null);
    m.quoteCreate.mockResolvedValue({
      id: 'q-1',
      amount: 50000,
      estimatedMinutes: 20,
      note: null,
    });
    m.serviceFindUnique.mockResolvedValue(service('PENDING'));
    m.queryRaw.mockResolvedValue([{ status: 'PENDING' }]);
    const res = await post();
    expect(res.status).toBe(201);
    expect(res.body.id).toBe('q-1');
    expect(m.serviceUpdate).toHaveBeenCalledTimes(1);
    expect(m.notifyClient).toHaveBeenCalled();

    m.serviceFindUnique.mockResolvedValue(service('QUOTED'));
    m.queryRaw.mockResolvedValue([{ status: 'QUOTED' }]);
    expect((await post()).status).toBe(201);
    expect(m.serviceUpdate).toHaveBeenCalledTimes(1);
  });

  it('200 y reemplaza la cotización si el operador ya había cotizado', async () => {
    as('op-user', 'OPERATOR');
    m.operatorFindUnique.mockResolvedValue(operator());
    m.serviceFindUnique.mockResolvedValue(service('QUOTED'));
    m.queryRaw.mockResolvedValue([{ status: 'QUOTED' }]);
    m.txQuoteFindUnique.mockResolvedValue({ id: 'q-1' });
    m.quoteUpdate.mockResolvedValue({
      id: 'q-1',
      amount: 50000,
      estimatedMinutes: 20,
      note: null,
    });
    const res = await post();
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('q-1');
    expect(m.quoteCreate).not.toHaveBeenCalled();
    expect(m.quoteUpdate.mock.calls[0]![0].data).toMatchObject({
      amount: 50000,
      estimatedMinutes: 20,
      note: null,
    });
  });

  it('409 si el servicio se aceptó mientras se cotizaba', async () => {
    as('op-user', 'OPERATOR');
    m.operatorFindUnique.mockResolvedValue(operator());
    m.serviceFindUnique.mockResolvedValue(service('QUOTED'));
    m.queryRaw.mockResolvedValue([{ status: 'ACTIVE' }]);
    const res = await post();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
    expect(m.quoteCreate).not.toHaveBeenCalled();
    expect(m.quoteUpdate).not.toHaveBeenCalled();
    expect(m.notifyClient).not.toHaveBeenCalled();
  });

  it('#23: 409 SERVICE_EXPIRED si venció y el barrido aún no pasó', async () => {
    as('op-user', 'OPERATOR');
    m.operatorFindUnique.mockResolvedValue(operator());
    m.serviceFindUnique.mockResolvedValue(service('PENDING'));
    m.queryRaw.mockResolvedValue([{ status: 'PENDING', expired: true }]);
    const res = await post();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SERVICE_EXPIRED');
    expect(m.quoteCreate).not.toHaveBeenCalled();
    expect(m.serviceUpdate).not.toHaveBeenCalled();
    expect(m.notifyClient).not.toHaveBeenCalled();
  });

  it('500 si falla la BD', async () => {
    as('op-user', 'OPERATOR');
    m.serviceFindUnique.mockRejectedValue(new Error('db down'));
    expect((await post()).status).toBe(500);
  });
});

describe('GET /services/:id/quotes', () => {
  const get = () => request(createApp()).get('/services/svc-1/quotes');

  it('404 si el servicio no existe', async () => {
    as('client-user', 'CLIENT');
    m.serviceFindUnique.mockResolvedValue(null);
    expect((await get()).status).toBe(404);
  });

  it('dueño ve todas; operador solo las suyas; sin perfil, lista vacía', async () => {
    m.serviceFindUnique.mockResolvedValue(service('QUOTED'));
    m.quoteFindMany.mockResolvedValue([
      {
        id: 'q-1',
        amount: 95000,
        operator: { truckType: 'Grúa', rating: 4, photoKey: null },
      },
    ]);

    as('client-user', 'CLIENT');
    expect((await get()).body).toMatchObject([{ id: 'q-1' }]);

    as('op-user', 'OPERATOR');
    m.operatorFindUnique.mockResolvedValue(operator());
    expect((await get()).status).toBe(200);
    expect(m.quoteFindMany.mock.calls.at(-1)![0].where).toEqual({
      serviceId: 'svc-1',
      operatorProfileId: 'op-a',
    });

    m.operatorFindUnique.mockResolvedValue(null);
    expect((await get()).body).toEqual([]);
  });

  it('#238: el dueño ve la reserva y el pago directo; el operador no', async () => {
    m.serviceFindUnique.mockResolvedValue(service('QUOTED'));
    m.operatorFindUnique.mockResolvedValue(operator());
    m.quoteFindMany.mockResolvedValueOnce([
      {
        id: 'q-1',
        amount: 95000,
        operator: { truckType: 'Grúa', rating: 4, photoKey: 'x' },
      },
    ]);

    as('client-user', 'CLIENT');
    expect((await get()).body).toEqual([
      {
        id: 'q-1',
        amount: 95000,
        commission: 9500,
        operatorAmount: 85500,
        operator: {
          truckType: 'Grúa',
          rating: 4,
          hasPhoto: false,
          photoVersion: null,
        },
      },
    ]);

    m.quoteFindMany.mockResolvedValue([{ id: 'q-1', amount: 95000 }]);
    as('op-user', 'OPERATOR');
    expect((await get()).body).toEqual([{ id: 'q-1', amount: 95000 }]);
  });

  it('cliente ajeno → 404; error de BD → 500', async () => {
    as('other-client', 'CLIENT');
    m.serviceFindUnique.mockResolvedValue(service());
    expect((await get()).status).toBe(404);
    m.serviceFindUnique.mockRejectedValue(new Error('db down'));
    expect((await get()).status).toBe(500);
  });
});

describe('POST /quotes/:id/accept', () => {
  const accept = (expectedAmount = 50000) =>
    request(createApp()).post('/quotes/q-a/accept').send({ expectedAmount });
  const quote = (status = 'QUOTED') => ({
    id: 'q-a',
    operatorProfileId: 'op-a',
    amount: 50000,
    service: service(status),
  });

  it('404 si la cotización no existe; 403 si no es el dueño', async () => {
    as('client-user', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue(null);
    expect((await accept()).status).toBe(404);
    as('other-client', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue(quote());
    expect((await accept()).status).toBe(403);
  });

  it('409 ALREADY_ACCEPTED si ya está ACTIVE o hay carrera (P2002)', async () => {
    as('client-user', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue(quote('ACTIVE'));
    expect((await accept()).body.code).toBe('ALREADY_ACCEPTED');

    m.quoteFindUnique.mockResolvedValue(quote());
    m.transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const race = await accept();
    expect(race.status).toBe(409);
    expect(race.body.code).toBe('ALREADY_ACCEPTED');
  });

  it('crea el Payment con la comisión del 10 % sobre el importe vigente', async () => {
    as('client-user', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue(quote());
    m.txServiceUpdateMany.mockResolvedValue({ count: 1 });
    m.txQuoteFindUniqueOrThrow.mockResolvedValue({ amount: 50000 });
    m.txServiceFindUniqueOrThrow.mockResolvedValue({
      id: 'svc-1',
      status: 'ACTIVE',
    });
    const res = await accept();
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ACTIVE');
    expect(m.paymentCreate.mock.calls[0]![0].create).toMatchObject({
      amount: 50000,
      commission: 5000,
      operatorAmount: 45000,
      status: 'PENDING',
    });
  });

  it('409 si al aceptar el servicio ya no está QUOTED', async () => {
    as('client-user', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue(quote());
    m.txServiceUpdateMany.mockResolvedValue({ count: 0 });
    m.txServiceFindUniqueOrThrow.mockResolvedValue({ status: 'ACTIVE' });
    expect((await accept()).body.code).toBe('ALREADY_ACCEPTED');
    m.txServiceFindUniqueOrThrow.mockResolvedValue({ status: 'CANCELLED' });
    const res = await accept();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
    expect(m.paymentCreate).not.toHaveBeenCalled();
  });

  it('#190: 409 sin tocar el servicio si una cuenta ya se eliminó', async () => {
    as('client-user', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue(quote());
    m.queryRaw.mockResolvedValue([
      { deletedAt: null },
      { deletedAt: new Date() },
    ]);
    const res = await accept();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
    expect(m.txServiceUpdateMany).not.toHaveBeenCalled();
    expect(m.paymentCreate).not.toHaveBeenCalled();
  });

  it('#62: 400 si falta expectedAmount', async () => {
    as('client-user', 'CLIENT');
    const res = await request(createApp()).post('/quotes/q-a/accept').send({});
    expect(res.status).toBe(400);
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it('#62: 409 QUOTE_CHANGED con el importe actual y sin pago', async () => {
    as('client-user', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue(quote());
    m.txServiceUpdateMany.mockResolvedValue({ count: 1 });
    m.txQuoteFindUniqueOrThrow.mockResolvedValue({ amount: 80000 });
    const res = await accept(50000);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('QUOTE_CHANGED');
    expect(res.body.amount).toBe(80000);
    expect(m.paymentCreate).not.toHaveBeenCalled();
  });

  it('#240: acepta una cotización guardada por debajo del mínimo', async () => {
    as('client-user', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue(quote());
    m.txServiceUpdateMany.mockResolvedValue({ count: 1 });
    m.txQuoteFindUniqueOrThrow.mockResolvedValue({ amount: 30000 });
    m.txServiceFindUniqueOrThrow.mockResolvedValue({ status: 'ACTIVE' });
    expect((await accept(30000)).status).toBe(200);
    expect(m.paymentCreate.mock.calls[0][0].create.amount).toBe(30000);
  });

  it('#23: la aceptación exige que el servicio no haya vencido', async () => {
    as('client-user', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue(quote());
    m.txServiceUpdateMany.mockResolvedValue({ count: 1 });
    m.txQuoteFindUniqueOrThrow.mockResolvedValue({ amount: 50000 });
    m.txServiceFindUniqueOrThrow.mockResolvedValue({ status: 'ACTIVE' });
    expect((await accept()).status).toBe(200);
    expect(m.txServiceUpdateMany.mock.calls[0]![0].where).toEqual({
      id: 'svc-1',
      status: 'QUOTED',
      expiresAt: { gt: expect.any(Date) },
    });
  });

  it('#23: 409 SERVICE_EXPIRED si venció y el barrido aún no pasó', async () => {
    as('client-user', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue(quote());
    m.txServiceUpdateMany.mockResolvedValue({ count: 0 });
    m.txServiceFindUniqueOrThrow.mockResolvedValue({
      status: 'QUOTED',
      expiresAt: new Date(Date.now() - 1000),
    });
    const res = await accept();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SERVICE_EXPIRED');
    expect(m.paymentCreate).not.toHaveBeenCalled();
  });

  it('409 INVALID_TRANSITION desde PENDING; 500 ante otro error', async () => {
    as('client-user', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue(quote('PENDING'));
    expect((await accept()).body.code).toBe('INVALID_TRANSITION');
    m.quoteFindUnique.mockResolvedValue(quote());
    m.transaction.mockRejectedValue(new Error('db down'));
    expect((await accept()).status).toBe(500);
  });
});

describe('#137: GET /quotes/estimate (neto del operador)', () => {
  const estimate = (query = '?amount=95001') =>
    request(createApp()).get(`/quotes/estimate${query}`);

  it('responde la comisión y lo que recibe el operador', async () => {
    as('op-user', 'OPERATOR');
    const res = await estimate();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      amount: 95001,
      commission: 9500,
      operatorAmount: 85501,
    });
  });

  it('coincide con el Payment que crea la aceptación', async () => {
    as('op-user', 'OPERATOR');
    const { body } = await estimate();

    as('client-user', 'CLIENT');
    m.quoteFindUnique.mockResolvedValue({
      id: 'q-1',
      operatorProfileId: 'op-a',
      service: service('QUOTED'),
    });
    m.txServiceUpdateMany.mockResolvedValue({ count: 1 });
    m.txQuoteFindUniqueOrThrow.mockResolvedValue({ amount: 95001 });
    await request(createApp())
      .post('/quotes/q-1/accept')
      .send({ expectedAmount: 95001 });

    expect(m.paymentCreate.mock.calls[0][0].create).toMatchObject(body);
  });

  it('#240: 400 si el importe es menor que el mínimo', async () => {
    as('op-user', 'OPERATOR');
    expect((await estimate('?amount=49999')).status).toBe(400);
    expect((await estimate('?amount=50000')).status).toBe(200);
  });

  it('401 sin sesión y 403 a un cliente', async () => {
    m.session.mockResolvedValue(null);
    expect((await estimate()).status).toBe(401);
    as('client-user', 'CLIENT');
    expect((await estimate()).status).toBe(403);
  });

  it.each([
    '',
    '?amount=',
    '?amount=9999',
    '?amount=2000001',
    '?amount=50000.5',
    '?amount=abc',
    '?amount=50000&rate=0',
  ])('400 con "%s"', async (query) => {
    as('op-user', 'OPERATOR');
    expect((await estimate(query)).status).toBe(400);
  });
});
