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
import { captured } from '../helpers/mockLogger';
import { prisma, resetDb } from './helpers';
import { createApp } from '../../src/app';
import { env } from '../../src/lib/env';
import {
  NOTICE_MAX_ATTEMPTS,
  NOTICE_RETRY_MINUTES,
  sendRefundCaseNotices,
} from '../../src/services/refundCaseNotice';

vi.mock('../../src/lib/logger', async (orig) =>
  (await import('../helpers/mockLogger')).withCapturedLogger(await orig()),
);
vi.mock('../../src/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(
        async ({ headers }: { headers: { authorization?: string } }) => {
          const id = headers.authorization?.replace('Bearer ', '');
          return id ? { user: { id, role: 'OPERATOR' } } : null;
        },
      ),
    },
  },
  authHandler: vi.fn((_req, _res, next) => next()),
}));

const MINUTE = 60_000;
const ROUNDS = 5;
const EMAIL = {
  RESEND_API_KEY: 're_marcador',
  REFUND_NOTICE_FROM: 'avisos@example.com',
  REFUND_NOTICE_TO: 'admin@example.com',
};
const PERSONAL = {
  clientName: 'Camila Pruebas',
  clientPhone: '+573000000801',
  operatorName: 'Oscar Ensayo',
  operatorPhone: '+573000000802',
  origin: 'Calle Inventada 123',
  destination: 'Carrera Ficticia 45',
  plate: 'AAA111',
};
const original = {
  RESEND_API_KEY: env.RESEND_API_KEY,
  REFUND_NOTICE_FROM: env.REFUND_NOTICE_FROM,
  REFUND_NOTICE_TO: env.REFUND_NOTICE_TO,
};

const app = createApp();
const fetchMock = vi.fn();
const sent = () => new Response('{"id":"x"}', { status: 200 });
const down = () => new Response('caído', { status: 503 });

beforeEach(async () => {
  await resetDb();
  captured.clear();
  Object.assign(env, EMAIL);
  fetchMock.mockReset().mockImplementation(async () => sent());
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  Object.assign(env, original);
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

async function paidService() {
  await prisma.user.createMany({
    data: [
      {
        id: 'client-1',
        name: PERSONAL.clientName,
        phoneNumber: PERSONAL.clientPhone,
      },
      {
        id: 'op-a',
        name: PERSONAL.operatorName,
        phoneNumber: PERSONAL.operatorPhone,
        role: 'OPERATOR',
      },
    ],
  });
  await prisma.clientProfile.create({
    data: { id: 'client-profile-1', userId: 'client-1' },
  });
  await prisma.operatorProfile.create({
    data: {
      id: 'op-profile-a',
      userId: 'op-a',
      truckType: 'grua',
      licensePlate: PERSONAL.plate,
      available: true,
    },
  });
  await prisma.service.create({
    data: {
      id: 'svc-1',
      clientProfileId: 'client-profile-1',
      type: 'BREAKDOWN',
      status: 'ACTIVE',
      originLat: 4.65,
      originLng: -74.1,
      originAddress: PERSONAL.origin,
      destAddress: PERSONAL.destination,
      expiresAt: new Date(Date.now() + 60 * MINUTE),
      assignedOperatorProfileId: 'op-profile-a',
    },
  });
  return prisma.payment.create({
    data: {
      id: 'pay-1',
      serviceId: 'svc-1',
      amount: 213000,
      commission: 21300,
      operatorAmount: 191700,
      status: 'CONFIRMED',
      confirmedAt: new Date(),
    },
  });
}

const cancel = () =>
  request(app)
    .post('/services/svc-1/cancel')
    .set({ Authorization: 'Bearer op-a' })
    .send({ expectedRefund: 'FULL' });

async function openCase(): Promise<string> {
  await paidService();
  const res = await cancel();
  expect(res.status).toBe(200);
  return res.body.refundCase.id;
}

const at = (time: number, signal?: AbortSignal) =>
  sendRefundCaseNotices({ clock: () => new Date(time), signal });

const bodies = () =>
  fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));

const notice = (refundCaseId: string) =>
  prisma.refundCaseNotice.findUnique({ where: { refundCaseId } });

const logged = (event: string) =>
  captured.entries().filter((line) => line.event === event);

describe('el correo de un caso nuevo (#248)', () => {
  it('lleva el número del caso y ningún otro dato', async () => {
    const id = await openCase();

    await at(Date.now());

    expect(bodies()).toEqual([
      {
        from: EMAIL.REFUND_NOTICE_FROM,
        to: EMAIL.REFUND_NOTICE_TO,
        subject: `Devolución nueva: caso ${id}`,
        text: `Hay una devolución nueva por hacer. Número del caso: ${id}`,
      },
    ]);
    const raw = String(fetchMock.mock.calls[0]![1].body);
    const withoutId = raw.replaceAll(id, '');
    for (const value of [
      ...Object.values(PERSONAL),
      '3000000801',
      '3000000802',
      '213000',
      '21300',
      '191700',
      'OPERATOR_CANCELLED',
      'svc-1',
      'pay-1',
    ]) {
      expect(withoutId).not.toContain(value);
    }
    expect(withoutId).not.toMatch(/\d/);
  });

  it('se envía una sola vez aunque el proceso siga corriendo', async () => {
    const id = await openCase();
    const t0 = Date.now();

    await at(t0);
    await at(t0 + MINUTE);
    await at(t0 + 48 * 60 * MINUTE);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]![1].headers['Idempotency-Key']).toBe(
      `refund-case/${id}`,
    );
    expect(await notice(id)).toMatchObject({
      attempts: 1,
      sentAt: new Date(t0),
    });
  });

  it('dos pasadas simultáneas envían un solo correo', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      await resetDb();
      fetchMock.mockClear();
      await openCase();

      await Promise.all([at(Date.now()), at(Date.now())]);

      expect(fetchMock).toHaveBeenCalledOnce();
    }
  });

  it('avisa también un caso creado por otra vía', async () => {
    const payment = await paidService();
    const other = await prisma.refundCase.create({
      data: {
        paymentId: payment.id,
        amount: 21300,
        reason: 'CLIENT_CANCELLED',
      },
    });

    await at(Date.now());

    expect(bodies()[0].text).toContain(other.id);
  });

  it('un caso ya cerrado no genera correo', async () => {
    const id = await openCase();
    await prisma.refundCase.update({
      where: { id },
      data: { status: 'DONE', closedAt: new Date() },
    });

    await at(Date.now());

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('cuando el correo falla (#248)', () => {
  it('la cancelación no espera ni llama al correo', async () => {
    fetchMock.mockRejectedValue(new Error('sin red'));

    const id = await openCase();

    expect(fetchMock).not.toHaveBeenCalled();
    await expect(at(Date.now())).resolves.toBe(0);
    expect(
      await prisma.refundCase.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({ status: 'PENDING' });
    expect(
      await prisma.service.findUniqueOrThrow({ where: { id: 'svc-1' } }),
    ).toMatchObject({ status: 'CANCELLED' });
  });

  it('un backend reiniciado reintenta cuando toca, no antes', async () => {
    const id = await openCase();
    const t0 = Date.now();
    fetchMock.mockImplementationOnce(async () => down());
    await at(t0);
    expect(await notice(id)).toMatchObject({ attempts: 1, sentAt: null });

    vi.resetModules();
    const restarted = await import('../../src/services/refundCaseNotice');
    const fresh = await import('../../src/lib/env');
    const db = await import('../../src/lib/prisma');
    Object.assign(fresh.env, EMAIL);
    try {
      await restarted.sendRefundCaseNotices({
        clock: () => new Date(t0 + MINUTE - 1),
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await restarted.sendRefundCaseNotices({
        clock: () => new Date(t0 + MINUTE),
      });
    } finally {
      await db.prisma.$disconnect();
    }

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await notice(id)).toMatchObject({
      attempts: 2,
      sentAt: new Date(t0 + MINUTE),
    });
  });

  it('se detiene al llegar al límite y lo deja en el log', async () => {
    const id = await openCase();
    fetchMock.mockImplementation(async () => down());
    let now = Date.now();

    await at(now);
    for (const minutes of NOTICE_RETRY_MINUTES) {
      now += minutes * MINUTE;
      await at(now);
    }
    await at(now + 30 * 24 * 60 * MINUTE);

    expect(NOTICE_MAX_ATTEMPTS).toBe(6);
    expect(fetchMock).toHaveBeenCalledTimes(NOTICE_MAX_ATTEMPTS);
    expect(await notice(id)).toMatchObject({
      attempts: NOTICE_MAX_ATTEMPTS,
      sentAt: null,
    });
    expect(logged('refund_case_notice_failed')).toHaveLength(5);
    expect(logged('refund_case_notice_gave_up')).toEqual([
      expect.objectContaining({ level: 50, refundCaseId: id, attempts: 6 }),
    ]);
  });

  it('con el conteo en cero vuelve a intentar un caso agotado', async () => {
    const id = await openCase();
    const now = Date.now();
    await prisma.refundCaseNotice.create({
      data: {
        refundCaseId: id,
        attempts: NOTICE_MAX_ATTEMPTS,
        nextAttemptAt: new Date(now - MINUTE),
      },
    });
    await at(now);
    expect(fetchMock).not.toHaveBeenCalled();

    await prisma.refundCaseNotice.update({
      where: { refundCaseId: id },
      data: { attempts: 0 },
    });
    await at(now);

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('todos los intentos caben en las 24 horas de la clave de Resend', () => {
    const total = NOTICE_RETRY_MINUTES.reduce((sum, m) => sum + m, 0);

    expect(total).toBeLessThan(24 * 60);
  });

  it('un caso que falla no impide avisar los demás', async () => {
    const failing = await openCase();
    const other = await prisma.refundCase.create({
      data: {
        paymentId: 'pay-1',
        amount: 21300,
        reason: 'CLIENT_CANCELLED',
        createdAt: new Date(Date.now() + 1000),
      },
    });
    fetchMock.mockImplementationOnce(async () => down());

    await expect(at(Date.now() + MINUTE)).resolves.toBe(1);

    expect(await notice(failing)).toMatchObject({ sentAt: null });
    expect((await notice(other.id))?.sentAt).not.toBeNull();
  });

  it('el log no lleva la llave, el destinatario ni datos personales', async () => {
    await openCase();
    fetchMock.mockImplementation(
      async () =>
        new Response(`${EMAIL.REFUND_NOTICE_TO} rechazado`, { status: 422 }),
    );

    await at(Date.now());

    expect(logged('refund_case_notice_failed')).toEqual([
      expect.objectContaining({ reason: 'Resend responded with HTTP 422' }),
    ]);
    for (const value of [
      EMAIL.RESEND_API_KEY,
      EMAIL.REFUND_NOTICE_TO,
      ...Object.values(PERSONAL),
    ]) {
      expect(captured.text()).not.toContain(value);
    }
  });
});

describe('apagado (#248)', () => {
  it('con el apagado en curso no toma ningún caso', async () => {
    const id = await openCase();

    await at(Date.now(), AbortSignal.abort());

    expect(fetchMock).not.toHaveBeenCalled();
    expect(await notice(id)).toBeNull();
  });
});

describe('sin llave configurada (#248)', () => {
  it('deja una sola línea en el log con el número y no llama a Resend', async () => {
    env.RESEND_API_KEY = undefined;
    const id = await openCase();
    captured.clear();

    await at(Date.now());
    await at(Date.now() + 24 * 60 * MINUTE);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(logged('refund_case_notice')).toEqual([
      expect.objectContaining({ level: 30, refundCaseId: id }),
    ]);
    for (const value of Object.values(PERSONAL)) {
      expect(captured.text()).not.toContain(value);
    }
  });
});
