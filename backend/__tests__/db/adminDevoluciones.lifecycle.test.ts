import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import request from 'supertest';
import type {
  PaymentAttemptStatus,
  PaymentStatus,
  RefundCaseReason,
  RefundCaseStatus,
} from '@prisma/client';
import { listAdminRefundCasesResponseSchema } from '@destrabe/shared';
import { prisma, resetDb } from './helpers';
import { createApp } from '../../src/app';

vi.mock('../../src/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(
        async ({ headers }: { headers: { authorization?: string } }) => {
          const id = headers.authorization?.replace('Bearer ', '');
          if (!id) return null;
          const role = id.startsWith('op-')
            ? 'OPERATOR'
            : id.startsWith('admin-')
              ? 'ADMIN'
              : 'CLIENT';
          return { user: { id, role } };
        },
      ),
    },
  },
  authHandler: vi.fn((_req, _res, next) => next()),
}));

const app = createApp();
const RESERVE = 20000;
const CLIENT_PHONE = '+573000000701';
const OPENED = new Date('2027-03-23T15:00:00.000Z');
const LIST = '/api/admin/refund-cases';

beforeEach(async () => {
  await resetDb();
  await seedPeople();
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

const as = (id: string) => ({ Authorization: `Bearer ${id}` });

async function seedPeople() {
  await prisma.user.createMany({
    data: [
      { id: 'client-1', phoneNumber: CLIENT_PHONE },
      { id: 'client-2', phoneNumber: '+573000000702' },
      { id: 'op-a', phoneNumber: '+573000000703', role: 'OPERATOR' },
      {
        id: 'admin-1',
        name: 'Ana Admin',
        phoneNumber: '+573000000704',
        role: 'ADMIN',
      },
      { id: 'admin-2', phoneNumber: '+573000000705', role: 'ADMIN' },
    ],
  });
  await prisma.clientProfile.createMany({
    data: [
      { id: 'profile-client-1', userId: 'client-1' },
      { id: 'profile-client-2', userId: 'client-2' },
    ],
  });
  await prisma.operatorProfile.create({
    data: {
      id: 'profile-op-a',
      userId: 'op-a',
      truckType: 'grua',
      licensePlate: 'AAA111',
    },
  });
}

interface CaseOptions {
  client?: string;
  operator?: string | null;
  reason?: RefundCaseReason;
  status?: RefundCaseStatus;
  createdAt?: Date;
  payment?: PaymentStatus;
  attempt?: PaymentAttemptStatus | null;
}

async function seedCase(
  key: string,
  {
    client = 'client-1',
    operator = 'profile-op-a',
    reason = 'OPERATOR_CANCELLED',
    status = 'PENDING',
    createdAt = OPENED,
    payment = 'CONFIRMED',
    attempt = 'APPROVED',
  }: CaseOptions = {},
) {
  await prisma.service.create({
    data: {
      id: `svc-${key}`,
      clientProfileId: `profile-${client}`,
      assignedOperatorProfileId: operator,
      type: 'BREAKDOWN',
      status: 'CANCELLED',
      cancelledAt: createdAt,
      cancelledBy: 'OPERATOR',
      originLat: 4.65,
      originLng: -74.1,
      originAddress: 'Calle 1',
      expiresAt: createdAt,
      payment: {
        create: {
          id: `pay-${key}`,
          amount: 200000,
          commission: RESERVE,
          operatorAmount: 180000,
          status: payment,
        },
      },
    },
  });
  if (attempt) {
    await prisma.paymentAttempt.create({
      data: {
        id: `att-${key}`,
        paymentId: `pay-${key}`,
        reference: `ref-${key}`,
        amount: RESERVE,
        status: attempt,
        transactionId: `tx-${key}`,
        receivedAmount: RESERVE,
        receivedCurrency: 'COP',
      },
    });
  }
  await prisma.refundCase.create({
    data: {
      id: `case-${key}`,
      paymentId: `pay-${key}`,
      attemptId: attempt ? `att-${key}` : null,
      amount: RESERVE,
      reason,
      status,
      createdAt,
      ...(status === 'DONE'
        ? { closedAt: createdAt, closedByUserId: 'admin-1' }
        : {}),
    },
  });
}

const reportNoShow = (key: string, client = 'client-1') =>
  prisma.noShowReport.create({
    data: {
      serviceId: `svc-${key}`,
      clientProfileId: `profile-${client}`,
      operatorProfileId: 'profile-op-a',
    },
  });

const daysAfter = (days: number) =>
  new Date(OPENED.getTime() + days * 86_400_000);

const list = (query = '', user = 'admin-1') =>
  request(app)
    .get(`${LIST}${query}`)
    .set(as(user))
    .then((res) => res);

const idsOf = (body: { items: { id: string }[] }) =>
  body.items.map(({ id }) => id);

describe('quién consulta las devoluciones (#247)', () => {
  it('sin sesión responde 401', async () => {
    expect((await request(app).get(LIST)).status).toBe(401);
  });

  it.each(['client-1', 'op-a'])(
    '%s recibe 404, también con una consulta inválida',
    async (user) => {
      await seedCase('a');

      for (const query of ['', '?limit=0']) {
        const res = await list(query, user);
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: 'Not Found', code: 'NOT_FOUND' });
      }
    },
  );
});

describe('lista de devoluciones (#247)', () => {
  it('trae lo necesario para devolver el dinero', async () => {
    await seedCase('a');

    const res = await list();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [
        {
          id: 'case-a',
          serviceId: 'svc-a',
          amount: RESERVE,
          currency: 'COP',
          reason: 'OPERATOR_CANCELLED',
          status: 'PENDING',
          createdAt: OPENED.toISOString(),
          dueDate: '2027-03-30',
          clientPhone: CLIENT_PHONE,
          reference: 'ref-a',
          transactionId: 'tx-a',
          clientReports: 0,
          operatorReports: 0,
          closedAt: null,
          closedBy: null,
          note: null,
        },
      ],
      nextCursor: null,
    });
    expect(listAdminRefundCasesResponseSchema.parse(res.body)).toEqual(
      res.body,
    );
  });

  it('pagina las pendientes de la más antigua a la más nueva', async () => {
    await seedCase('nueva', { createdAt: daysAfter(2) });
    await seedCase('empate-b', { createdAt: daysAfter(1) });
    await seedCase('empate-a', { createdAt: daysAfter(1) });
    await seedCase('vieja');
    await seedCase('hecha', { status: 'DONE', createdAt: daysAfter(-1) });

    const first = await list('?limit=2');
    expect(idsOf(first.body)).toEqual(['case-vieja', 'case-empate-a']);
    const second = await list(`?limit=2&cursor=${first.body.nextCursor}`);
    expect(idsOf(second.body)).toEqual(['case-empate-b', 'case-nueva']);
    expect(second.body.nextCursor).toBeNull();
  });

  it('las hechas van aparte, de la más nueva a la más antigua', async () => {
    await seedCase('pendiente');
    await seedCase('hecha-1', { status: 'DONE' });
    await seedCase('hecha-2', { status: 'DONE', createdAt: daysAfter(1) });

    const first = await list('?status=DONE&limit=1');
    expect(idsOf(first.body)).toEqual(['case-hecha-2']);
    expect(first.body.items[0]).toMatchObject({
      closedAt: daysAfter(1).toISOString(),
      closedBy: { id: 'admin-1', name: 'Ana Admin' },
    });
    const second = await list(
      `?status=DONE&limit=1&cursor=${first.body.nextCursor}`,
    );
    expect(idsOf(second.body)).toEqual(['case-hecha-1']);
    expect(second.body.nextCursor).toBeNull();
  });

  it('cuenta los reportes del cliente y los del operador', async () => {
    await seedCase('a', { reason: 'OPERATOR_NO_SHOW' });
    await seedCase('b', { status: 'DONE' });
    await seedCase('c', { client: 'client-2', status: 'DONE' });
    await reportNoShow('a');
    await reportNoShow('b');
    await reportNoShow('c', 'client-2');

    const res = await list();

    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      clientReports: 2,
      operatorReports: 3,
    });
  });

  it('un pago doble trae la referencia que conoce Wompi', async () => {
    await seedCase('a', { reason: 'DUPLICATE', attempt: 'REFUND_PENDING' });
    await prisma.paymentAttempt.update({
      where: { id: 'att-a' },
      data: { reference: 'ref-a:tx-doble', transactionId: 'tx-doble' },
    });

    expect((await list()).body.items[0]).toMatchObject({
      reference: 'ref-a',
      transactionId: 'tx-doble',
    });
  });

  it('sin operador, intento ni teléfono responde null en esos datos', async () => {
    await seedCase('a', { operator: null, attempt: null });
    await prisma.user.update({
      where: { id: 'client-1' },
      data: { phoneNumber: null, deletedAt: new Date() },
    });

    const res = await list();

    expect(res.body.items[0]).toMatchObject({
      clientPhone: null,
      reference: null,
      transactionId: null,
      operatorReports: null,
      clientReports: 0,
    });
  });

  it.each(['?limit=0', '?status=OTRO', '?cursor=abc', '?otro=1'])(
    'la consulta %s responde 400',
    async (query) => {
      const res = await list(query);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    },
  );
});

const close = (
  key: string,
  body: Record<string, unknown> = { note: 'Nequi, 23 de marzo' },
  user = 'admin-1',
) =>
  request(app)
    .post(`${LIST}/case-${key}/close`)
    .set(as(user))
    .send(body)
    .then((res) => res);

const caseRow = (key: string) =>
  prisma.refundCase.findUniqueOrThrow({ where: { id: `case-${key}` } });

const paymentStatus = async (key: string) =>
  (await prisma.payment.findUniqueOrThrow({ where: { id: `pay-${key}` } }))
    .status;

async function expectOpen(key: string) {
  expect(await caseRow(key)).toMatchObject({
    status: 'PENDING',
    closedAt: null,
    closedByUserId: null,
    note: null,
  });
  expect(await paymentStatus(key)).toBe('CONFIRMED');
}

describe('quién cierra una devolución (#247)', () => {
  it('sin sesión responde 401 y nada cambia', async () => {
    await seedCase('a');

    const res = await request(app).post(`${LIST}/case-a/close`).send({});

    expect(res.status).toBe(401);
    await expectOpen('a');
  });

  it.each(['client-1', 'op-a'])(
    '%s recibe 404, también con un cuerpo inválido, y nada cambia',
    async (user) => {
      await seedCase('a');

      for (const body of [{}, { note: 5 }]) {
        const res = await close('a', body, user);
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: 'Not Found', code: 'NOT_FOUND' });
      }
      await expectOpen('a');
    },
  );

  it('quien dejó de ser administrador recibe 404 y nada cambia', async () => {
    await seedCase('a');
    await prisma.user.update({
      where: { id: 'admin-1' },
      data: { role: 'CLIENT' },
    });

    expect((await close('a')).status).toBe(404);
    await expectOpen('a');
  });

  it('un caso que no existe responde 404', async () => {
    expect((await close('nada')).status).toBe(404);
  });

  it.each([{ note: 'x'.repeat(501) }, { note: 5 }, { otro: 'dato' }])(
    'un cuerpo inválido responde 400 y nada cambia',
    async (body) => {
      await seedCase('a');

      expect((await close('a', body)).status).toBe(400);
      await expectOpen('a');
    },
  );
});

describe('cerrar una devolución (#247)', () => {
  it('guarda quién, cuándo y la nota, y el pago queda devuelto', async () => {
    await seedCase('a');
    const closedAt = daysAfter(2);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(closedAt);

    const res = await close('a', { note: '  Nequi, 25 de marzo ' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: 'case-a',
      status: 'DONE',
      closedAt: closedAt.toISOString(),
      closedBy: { id: 'admin-1', name: 'Ana Admin' },
      note: 'Nequi, 25 de marzo',
    });
    expect(await caseRow('a')).toMatchObject({
      status: 'DONE',
      closedAt,
      closedByUserId: 'admin-1',
      note: 'Nequi, 25 de marzo',
    });
    expect(await paymentStatus('a')).toBe('REFUNDED');
    expect(idsOf((await list()).body)).toEqual([]);
    expect(idsOf((await list('?status=DONE')).body)).toEqual(['case-a']);
  });

  it.each([{}, { note: '   ' }])('admite cerrar sin nota', async (body) => {
    await seedCase('a');

    const res = await close('a', body);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'DONE', note: null });
  });

  it('el caso de un pago sin intentos también lo deja devuelto', async () => {
    await seedCase('a', { attempt: null });

    expect((await close('a')).status).toBe(200);
    expect(await paymentStatus('a')).toBe('REFUNDED');
  });

  it.each([
    ['DUPLICATE', 'CONFIRMED'],
    ['AMOUNT_MISMATCH', 'PENDING'],
    ['SERVICE_CHANGED', 'FAILED'],
    ['LATE', 'FAILED'],
  ] as const)(
    'el caso %s no cambia el pago, que sigue %s',
    async (reason, payment) => {
      await seedCase('a', { reason, payment, attempt: 'REFUND_PENDING' });

      expect((await close('a')).status).toBe(200);
      expect((await caseRow('a')).status).toBe('DONE');
      expect(await paymentStatus('a')).toBe(payment);
    },
  );

  it('repetirlo responde el mismo caso y no cambia nada', async () => {
    await seedCase('a');
    const first = await close('a');
    const stored = await caseRow('a');

    const again = await close('a', { note: 'Otra nota' }, 'admin-2');

    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    expect(await caseRow('a')).toEqual(stored);
  });

  it('dos cierres a la vez dejan uno solo', async () => {
    await seedCase('a');

    const responses = await Promise.all([
      close('a', { note: 'Uno' }, 'admin-1'),
      close('a', { note: 'Dos' }, 'admin-2'),
    ]);

    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(responses[0]!.body).toEqual(responses[1]!.body);
    const stored = await caseRow('a');
    expect([
      ['admin-1', 'Uno'],
      ['admin-2', 'Dos'],
    ]).toContainEqual([stored.closedByUserId, stored.note]);
    expect(await paymentStatus('a')).toBe('REFUNDED');
  });
});

const detail = (key: string, user: string) =>
  request(app)
    .get(`/services/svc-${key}`)
    .set(as(user))
    .then((res) => res);

describe('después de cerrar una devolución (#247)', () => {
  it('el detalle del cliente deja de mostrar el cobro por devolver', async () => {
    await seedCase('a', { reason: 'LATE', attempt: 'REFUND_PENDING' });
    await prisma.paymentAttempt.create({
      data: {
        paymentId: 'pay-a',
        reference: 'ref-a-2',
        amount: 5000,
        status: 'REFUND_PENDING',
        receivedAmount: 5000,
        receivedCurrency: 'COP',
      },
    });
    expect((await detail('a', 'client-1')).body.refund.amount).toBe(25000);

    expect((await close('a')).status).toBe(200);

    expect((await detail('a', 'client-1')).body.refund.amount).toBe(5000);
    await prisma.paymentAttempt.delete({ where: { reference: 'ref-a-2' } });
    expect((await detail('a', 'client-1')).body.refund).toBeNull();
  });

  it('el operador no recibe datos del cliente, pero sí el motivo', async () => {
    await seedCase('a', { reason: 'OPERATOR_NO_SHOW' });
    const { createdAt } = await reportNoShow('a');
    expect((await detail('a', 'op-a')).body).not.toHaveProperty(
      'originAddress',
    );

    expect((await close('a')).status).toBe(200);

    const res = await detail('a', 'op-a');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'CANCELLED',
      cancelledAt: OPENED.toISOString(),
      cancelledBy: 'OPERATOR',
      noShowReport: { createdAt: createdAt.toISOString() },
      payment: { status: 'REFUNDED' },
    });
    expect(res.body).not.toHaveProperty('originAddress');
    expect(res.body).not.toHaveProperty('client');
  });

  it('el cliente puede eliminar su cuenta', async () => {
    await seedCase('a');
    const remove = () =>
      request(app)
        .delete('/api/me')
        .set(as('client-1'))
        .then((res) => res);
    const blocked = await remove();
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('PENDING_REFUND');

    expect((await close('a')).status).toBe(200);

    expect((await remove()).status).toBe(204);
  });
});
