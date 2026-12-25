import { createHash } from 'node:crypto';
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
import {
  LATE_CHECK_WINDOW_MS,
  PAYMENT_CHECK_CONCURRENCY,
  checkOpenAttempts,
  waitForBackgroundChecks,
} from '../../src/services/paymentCheck';
import { releaseOverdueServices } from '../../src/jobs/serviceExpiry.job';
import { prisma, resetDb } from './helpers';
import { createApp } from '../../src/app';
import { env } from '../../src/lib/env';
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
          if (!id) return null;
          return {
            user: { id, role: id.startsWith('op-') ? 'OPERATOR' : 'CLIENT' },
          };
        },
      ),
    },
  },
  authHandler: vi.fn((_req, _res, next) => next()),
}));

const WOMPI = {
  PAYMENT_GATEWAY: 'wompi' as const,
  WOMPI_PUBLIC_KEY: 'pub_test_llave-publica',
  WOMPI_INTEGRITY_SECRET: 'test_integrity_secreto',
  WOMPI_EVENTS_SECRET: 'test_events_secreto',
  WOMPI_PRIVATE_KEY: 'prv_test_llave-privada',
};
const original = {
  PAYMENT_GATEWAY: env.PAYMENT_GATEWAY,
  WOMPI_PUBLIC_KEY: env.WOMPI_PUBLIC_KEY,
  WOMPI_INTEGRITY_SECRET: env.WOMPI_INTEGRITY_SECRET,
  WOMPI_EVENTS_SECRET: env.WOMPI_EVENTS_SECRET,
  WOMPI_PRIVATE_KEY: env.WOMPI_PRIVATE_KEY,
  PAYMENT_COMMISSION_RATE: env.PAYMENT_COMMISSION_RATE,
};

const app = createApp();
const fetchMock = vi.fn();
const sha256 = (text: string) =>
  createHash('sha256').update(text).digest('hex');
const as = (id: string) => ({ Authorization: `Bearer ${id}` });

beforeEach(async () => {
  await resetDb();
  Object.assign(env, WOMPI, { PAYMENT_COMMISSION_RATE: 10 });
  setFeatureFlagStore(configFlagStore({ pagoSimulado: { mode: 'all' } }));
});

afterEach(() => {
  Object.assign(env, original);
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  setFeatureFlagStore(configFlagStore({}));
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

async function acceptedService() {
  await prisma.user.createMany({
    data: [
      { id: 'client-1', phoneNumber: '+573000000701' },
      { id: 'op-a', phoneNumber: '+573000000702', role: 'OPERATOR' },
    ],
  });
  const client = await prisma.clientProfile.create({
    data: { userId: 'client-1' },
  });
  await prisma.operatorProfile.create({
    data: {
      id: 'op-profile-a',
      userId: 'op-a',
      truckType: 'grua',
      licensePlate: 'AAA111',
      available: true,
    },
  });
  await prisma.service.create({
    data: {
      id: 'svc-1',
      clientProfileId: client.id,
      type: 'BREAKDOWN',
      status: 'QUOTED',
      originLat: 4.65,
      originLng: -74.1,
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  });
  await prisma.quote.create({
    data: {
      id: 'quote-a',
      serviceId: 'svc-1',
      operatorProfileId: 'op-profile-a',
      amount: 200000,
    },
  });
  const accepted = await request(app)
    .post('/quotes/quote-a/accept')
    .set(as('client-1'))
    .send({ expectedAmount: 200000 });
  expect(accepted.status).toBe(200);
  return prisma.payment.findUniqueOrThrow({ where: { serviceId: 'svc-1' } });
}

const init = (paymentId: string) =>
  request(app).post(`/payments/${paymentId}/init`).set(as('client-1'));

async function checkout(paymentId: string) {
  const res = await init(paymentId);
  expect(res.status).toBe(200);
  return new URL(res.body.redirectUrl);
}

function event(
  transaction: Record<string, unknown>,
  secret = WOMPI.WOMPI_EVENTS_SECRET,
) {
  const timestamp = 1766761800;
  const tx = {
    id: 'wompi-tx-1',
    amount_in_cents: 2000000,
    currency: 'COP',
    status: 'APPROVED',
    ...transaction,
  };
  const checksum = sha256(
    `${tx.id}${tx.status}${tx.amount_in_cents}${timestamp}${secret}`,
  ).toUpperCase();
  return {
    event: 'transaction.updated',
    data: { transaction: tx },
    environment: 'test',
    signature: {
      properties: [
        'transaction.id',
        'transaction.status',
        'transaction.amount_in_cents',
      ],
      checksum,
    },
    timestamp,
    sent_at: '2026-12-26T15:10:00.000Z',
  };
}

const notify = (body: unknown) =>
  request(app).post('/payments/webhook').send(body);

const service = () =>
  prisma.service.findUniqueOrThrow({
    where: { id: 'svc-1' },
    include: { payment: { include: { attempts: true } } },
  });

function wompiTransaction(overrides: Record<string, unknown> = {}) {
  return {
    id: 'wompi-tx-1',
    amount_in_cents: 2000000,
    currency: 'COP',
    status: 'APPROVED',
    ...overrides,
  };
}

function wompiAnswers(answer: () => Response | Promise<Response>) {
  fetchMock.mockImplementation(async () => answer());
  vi.stubGlobal('fetch', fetchMock);
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

async function openReference(paymentId: string) {
  const url = await checkout(paymentId);
  return url.searchParams.get('reference')!;
}

const visit = (reference: string, id?: string) =>
  request(app)
    .get(`/payments/return/${encodeURIComponent(reference)}`)
    .query(id === undefined ? {} : { id });

async function comeBack(reference: string, id?: string) {
  const res = await visit(reference, id);
  await waitForBackgroundChecks();
  return res;
}

const at = (date: Date) => ({ clock: () => date });

async function openAttempts(count: number) {
  await prisma.user.create({
    data: { id: 'client-n', phoneNumber: '+573000000799' },
  });
  const client = await prisma.clientProfile.create({
    data: { userId: 'client-n' },
  });
  const references: string[] = [];
  for (let i = 0; i < count; i++) {
    const service = await prisma.service.create({
      data: {
        clientProfileId: client.id,
        type: 'BREAKDOWN',
        status: 'AWAITING_PAYMENT',
        originLat: 4.65,
        originLng: -74.1,
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    const payment = await prisma.payment.create({
      data: {
        serviceId: service.id,
        amount: 200000,
        commission: 20000,
        operatorAmount: 180000,
        dueAt: new Date(Date.now() + 600_000),
      },
    });
    const attempt = await prisma.paymentAttempt.create({
      data: {
        paymentId: payment.id,
        reference: `reserva-n-${i}`,
        amount: 20000,
      },
    });
    references.push(attempt.reference);
  }
  return references;
}

describe('volver del checkout de Wompi (#237)', () => {
  it('la dirección del checkout trae la página de regreso con la referencia', async () => {
    const payment = await acceptedService();

    const url = await checkout(payment.id);

    expect(url.searchParams.get('redirect-url')).toBe(
      `${env.BETTER_AUTH_URL.replace(/\/+$/, '')}/payments/return/${url.searchParams.get('reference')}`,
    );
  });

  it('al volver consulta la transacción y confirma sin esperar el aviso', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    wompiAnswers(() => json(200, { data: wompiTransaction({ reference }) }));

    const res = await comeBack(reference, 'wompi-tx-1');

    expect(res.status).toBe(200);
    expect(res.type).toBe('text/html');
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://sandbox.wompi.co/v1/transactions/wompi-tx-1');
    expect(init.headers.Authorization).toBe(
      `Bearer ${WOMPI.WOMPI_PRIVATE_KEY}`,
    );
    expect(await service()).toMatchObject({
      status: 'ACTIVE',
      payment: {
        status: 'CONFIRMED',
        attempts: [{ status: 'APPROVED', transactionId: 'wompi-tx-1' }],
      },
    });
  });

  it('un rechazo consultado deja reintentar', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    wompiAnswers(() =>
      json(200, { data: wompiTransaction({ reference, status: 'DECLINED' }) }),
    );

    await comeBack(reference, 'wompi-tx-1');

    expect(await service()).toMatchObject({
      status: 'AWAITING_PAYMENT',
      payment: { status: 'FAILED', attempts: [{ status: 'DECLINED' }] },
    });
  });

  it('los datos del navegador no confirman: manda lo que responde Wompi', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    wompiAnswers(() =>
      json(200, { data: wompiTransaction({ reference, status: 'PENDING' }) }),
    );

    const res = await comeBack(reference, 'wompi-tx-1');

    expect(res.status).toBe(200);
    expect(await service()).toMatchObject({
      status: 'AWAITING_PAYMENT',
      payment: { status: 'PENDING', attempts: [{ status: 'PENDING' }] },
    });
  });

  it('una transacción de otra referencia no cambia nada', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    wompiAnswers(() =>
      json(200, { data: wompiTransaction({ reference: 'reserva-ajena' }) }),
    );

    const res = await comeBack(reference, 'wompi-tx-1');

    expect(res.status).toBe(200);
    expect(await service()).toMatchObject({
      status: 'AWAITING_PAYMENT',
      payment: { status: 'PENDING', attempts: [{ status: 'PENDING' }] },
    });
  });

  it('la página es la misma para una referencia desconocida y no consulta', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    wompiAnswers(() => json(200, { data: wompiTransaction({ reference }) }));

    const known = await comeBack(reference, 'wompi-tx-1');
    const unknown = await comeBack('reserva-desconocida', 'wompi-tx-1');

    expect(unknown.status).toBe(200);
    expect(unknown.text).toBe(known.text);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('un id con caracteres no permitidos no consulta', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    wompiAnswers(() => json(200, { data: wompiTransaction({ reference }) }));

    await comeBack(reference, '../payment_links');
    await comeBack(reference, 'x'.repeat(65));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('volver varias veces seguidas consulta una sola vez', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    wompiAnswers(() =>
      json(200, { data: wompiTransaction({ reference, status: 'PENDING' }) }),
    );

    await comeBack(reference, 'wompi-tx-1');
    await comeBack(reference, 'wompi-tx-1');
    await comeBack(reference);

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('un intento ya cobrado no se vuelve a consultar', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    await notify(event({ reference }));
    wompiAnswers(() => json(200, { data: wompiTransaction({ reference }) }));

    await comeBack(reference, 'wompi-tx-1');

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('si Wompi falla la página responde igual y nada cambia', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    wompiAnswers(() => json(500, { error: 'boom' }));

    const res = await comeBack(reference, 'wompi-tx-1');

    expect(res.status).toBe(200);
    expect(await service()).toMatchObject({
      status: 'AWAITING_PAYMENT',
      payment: { status: 'PENDING' },
    });
  });

  it('el aviso y la consulta a la vez confirman una sola vez', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    wompiAnswers(() => json(200, { data: wompiTransaction({ reference }) }));

    const [notified, returned] = await Promise.all([
      notify(event({ reference })),
      comeBack(reference, 'wompi-tx-1'),
    ]);

    expect(notified.status).toBe(200);
    expect(returned.status).toBe(200);
    const after = await service();
    expect(after).toMatchObject({
      status: 'ACTIVE',
      payment: { status: 'CONFIRMED' },
    });
    expect(after.payment!.attempts).toEqual([
      expect.objectContaining({
        status: 'APPROVED',
        transactionId: 'wompi-tx-1',
        refundReason: null,
      }),
    ]);
  });

  it('con el pago simulado la página no consulta a Wompi', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    Object.assign(env, { PAYMENT_GATEWAY: 'stub' });
    wompiAnswers(() => json(200, { data: wompiTransaction({ reference }) }));

    const res = await comeBack(reference, 'wompi-tx-1');

    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await service()).status).toBe('AWAITING_PAYMENT');
  });
});

describe('la página de vuelta no espera a Wompi (#267)', () => {
  it('responde antes de que Wompi conteste y luego aplica el resultado', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    let answer: (res: Response) => void = () => {};
    wompiAnswers(() => new Promise<Response>((resolve) => (answer = resolve)));

    const res = await visit(reference, 'wompi-tx-1');

    expect(res.status).toBe(200);
    expect((await service()).status).toBe('AWAITING_PAYMENT');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    answer(json(200, { data: wompiTransaction({ reference }) }));
    await waitForBackgroundChecks();
    expect((await service()).status).toBe('ACTIVE');
  });
});

describe('consultar los intentos abiertos antes del plazo (#237)', () => {
  it('confirma un intento abierto buscándolo por referencia', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    wompiAnswers(() => json(200, { data: [wompiTransaction({ reference })] }));

    await checkOpenAttempts(at(new Date()));

    expect(fetchMock.mock.calls[0][0]).toBe(
      `https://sandbox.wompi.co/v1/transactions?reference=${reference}`,
    );
    expect(await service()).toMatchObject({
      status: 'ACTIVE',
      payment: { status: 'CONFIRMED' },
    });
  });

  it('no vuelve a consultar un intento consultado hace menos de 30 segundos', async () => {
    const payment = await acceptedService();
    await openReference(payment.id);
    wompiAnswers(() => json(200, { data: [] }));
    const now = new Date();

    await checkOpenAttempts(at(now));
    await checkOpenAttempts(at(new Date(now.getTime() + 29_000)));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await checkOpenAttempts(at(new Date(now.getTime() + 31_000)));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('pasado el margen después del plazo ya no consulta', async () => {
    const payment = await acceptedService();
    await openReference(payment.id);
    wompiAnswers(() => json(200, { data: [] }));

    await checkOpenAttempts(
      at(new Date(payment.dueAt!.getTime() + LATE_CHECK_WINDOW_MS + 1)),
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('después del plazo sigue consultando y un aprobado al final va a devolución', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    const afterDue = new Date(payment.dueAt!.getTime() + 1);
    await releaseOverdueServices(afterDue);
    wompiAnswers(() => json(200, { data: [wompiTransaction({ reference })] }));

    await checkOpenAttempts(at(new Date(payment.dueAt!.getTime() + 60_000)));

    const after = await service();
    expect(after.status).toBe('PENDING');
    expect(after.payment!.attempts).toEqual([
      expect.objectContaining({
        status: 'REFUND_PENDING',
        transactionId: 'wompi-tx-1',
      }),
    ]);
  });

  it.each([
    ['rechazo y luego aprobado', ['DECLINED', 'APPROVED']],
    ['aprobado y luego rechazo', ['APPROVED', 'DECLINED']],
  ])(
    'con %s en la misma referencia aplica primero el aprobado',
    async (_name, statuses) => {
      const payment = await acceptedService();
      const reference = await openReference(payment.id);
      wompiAnswers(() =>
        json(200, {
          data: statuses.map((status, i) =>
            wompiTransaction({
              reference,
              status,
              id: `wompi-tx-${status}-${i}`,
            }),
          ),
        }),
      );

      await checkOpenAttempts(at(new Date()));

      const after = await service();
      expect(after).toMatchObject({
        status: 'ACTIVE',
        payment: { status: 'CONFIRMED' },
      });
      expect(after.payment!.attempts).toEqual([
        expect.objectContaining({
          status: 'APPROVED',
          transactionId: expect.stringContaining('APPROVED'),
          refundReason: null,
        }),
      ]);
    },
  );

  it('consulta con una concurrencia acotada', async () => {
    const references = await openAttempts(PAYMENT_CHECK_CONCURRENCY + 3);
    let running = 0;
    let peak = 0;
    wompiAnswers(async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 50));
      running -= 1;
      return json(200, { data: [] });
    });

    const checked = await checkOpenAttempts(at(new Date()));

    expect(checked).toBe(references.length);
    expect(fetchMock).toHaveBeenCalledTimes(references.length);
    expect(peak).toBe(PAYMENT_CHECK_CONCURRENCY);
  });

  it('marca checkedAt con la hora de cada consulta, no la del inicio', async () => {
    const payment = await acceptedService();
    await openReference(payment.id);
    wompiAnswers(() => json(200, { data: [] }));
    const start = Date.now();
    let tick = 0;

    await checkOpenAttempts({
      clock: () => new Date(start + 1_000 * tick++),
    });

    const attempt = await prisma.paymentAttempt.findFirstOrThrow({
      where: { paymentId: payment.id },
    });
    expect(attempt.checkedAt!.getTime()).toBeGreaterThan(start);
  });

  it('al apagar se corta sin consultar más', async () => {
    await openAttempts(PAYMENT_CHECK_CONCURRENCY + 3);
    const shutdown = new AbortController();
    wompiAnswers(() => {
      shutdown.abort();
      return json(200, { data: [] });
    });

    await checkOpenAttempts({ signal: shutdown.signal });

    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(
      PAYMENT_CHECK_CONCURRENCY,
    );
    for (const [, init] of fetchMock.mock.calls) {
      expect(init.signal.aborted).toBe(true);
    }
  });

  it('si Wompi no responde, el operador queda libre a tiempo y el cobro tardío va a devolución', async () => {
    const payment = await acceptedService();
    const reference = await openReference(payment.id);
    wompiAnswers(() => Promise.reject(new TypeError('fetch failed')));

    await expect(checkOpenAttempts(at(new Date()))).resolves.toBe(0);
    const released = await releaseOverdueServices(
      new Date(payment.dueAt!.getTime() + 1),
    );
    expect(released).toBe(1);

    const late = await notify(event({ reference }));

    expect(late.status).toBe(200);
    const after = await service();
    expect(after.status).toBe('PENDING');
    expect(after.payment!.attempts).toEqual([
      expect.objectContaining({
        status: 'REFUND_PENDING',
        refundReason: 'SERVICE_CHANGED',
      }),
    ]);
  });
});
