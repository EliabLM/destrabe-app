import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  WompiPaymentGateway,
  eventChecksum,
  integritySignature,
} from '../src/services/wompiGateway';
import { getPaymentGateway } from '../src/services/paymentFactory';
import { env } from '../src/lib/env';
import { PaymentGatewayError } from '../src/services/paymentGateway';

const PUBLISHED_INTEGRITY_SECRET =
  'prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6';
const PUBLISHED_EVENTS_SECRET = 'prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z';
const PUBLISHED_EVENT_CHAIN =
  '1234-1610641025-49201APPROVED44900001530291411prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z';

const CONFIG = {
  publicKey: 'pub_test_llave-publica',
  integritySecret: 'test_integrity_secreto',
  eventsSecret: 'test_events_secreto',
  privateKey: 'prv_test_llave-privada',
  returnUrl: 'https://api.destrabe.test/payments/return',
};

const sha256 = (text: string) =>
  createHash('sha256').update(text).digest('hex');

function publishedEvent() {
  return {
    event: 'transaction.updated',
    data: {
      transaction: {
        id: '1234-1610641025-49201',
        amount_in_cents: 4490000,
        reference: 'MZQ3X2DE2SMX',
        customer_email: 'juan.perez@gmail.com',
        currency: 'COP',
        payment_method_type: 'NEQUI',
        redirect_url: 'https://mitienda.com.co/pagos/redireccion',
        status: 'APPROVED',
        shipping_address: null,
        payment_link_id: null,
        payment_source_id: null,
      },
    },
    environment: 'prod',
    signature: {
      properties: [
        'transaction.id',
        'transaction.status',
        'transaction.amount_in_cents',
      ],
      checksum: '',
    },
    timestamp: 1530291411,
    sent_at: '2018-07-20T16:45:05.000Z',
  };
}

function signed(
  transaction: Record<string, unknown> = {},
  secret = CONFIG.eventsSecret,
) {
  const event = publishedEvent();
  Object.assign(event.data.transaction, {
    reference: 'reserva-1',
    amount_in_cents: 2000000,
    ...transaction,
  });
  event.signature.checksum = eventChecksum(event, secret)!.toUpperCase();
  return event;
}

const gateway = new WompiPaymentGateway(CONFIG);

const rejection = (payload: unknown) =>
  gateway.processWebhook(payload).then(
    () => null,
    (err: { status: number; code: string }) => ({
      status: err.status,
      code: err.code,
    }),
  );

describe('firmas de Wompi con sus ejemplos publicados (#236)', () => {
  it('la firma de integridad sin expiración da el hash publicado', () => {
    expect(
      integritySignature(
        {
          reference: 'sk8-438k4-xmxm392-sn2m',
          amountInCents: 2490000,
          currency: 'COP',
        },
        PUBLISHED_INTEGRITY_SECRET,
      ),
    ).toBe('37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5');
  });

  it('la firma de integridad con expiración firma la cadena publicada', () => {
    expect(
      integritySignature(
        {
          reference: 'sk8-438k4-xmxm392-sn2m',
          amountInCents: 2490000,
          currency: 'COP',
          expirationTime: '2023-06-09T20:28:50.000Z',
        },
        PUBLISHED_INTEGRITY_SECRET,
      ),
    ).toBe('e972f58e7de36b283fbb93d9318d39a54ffdff4e8e917b534f30d63c9d7bb89c');
  });

  it('la firma del evento publicado es el SHA-256 de la cadena publicada', () => {
    expect(eventChecksum(publishedEvent(), PUBLISHED_EVENTS_SECRET)).toBe(
      sha256(PUBLISHED_EVENT_CHAIN),
    );
    expect(sha256(PUBLISHED_EVENT_CHAIN)).toBe(
      '5a18ec5e8fdb7df463e9f94774cba8f583ba21bd04a09ceff2ea68a4bc0aefbe',
    );
  });

  it('una propiedad firmada que no existe no da firma', () => {
    const event = publishedEvent();
    event.signature.properties.push('transaction.no_existe');

    expect(eventChecksum(event, PUBLISHED_EVENTS_SECRET)).toBeNull();
  });
});

describe('WompiPaymentGateway.initPayment (#236)', () => {
  it('arma la dirección del checkout con la firma y la expiración', async () => {
    const expiresAt = new Date('2026-12-26T15:10:00.000Z');

    const result = await gateway.initPayment({
      reference: 'reserva-1',
      amount: 20000,
      currency: 'COP',
      expiresAt,
    });

    const url = new URL(result.redirectUrl!);
    expect(`${url.origin}${url.pathname}`).toBe('https://checkout.wompi.co/p/');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      'public-key': CONFIG.publicKey,
      currency: 'COP',
      'amount-in-cents': '2000000',
      reference: 'reserva-1',
      'expiration-time': '2026-12-26T15:10:00.000Z',
      'signature:integrity': sha256(
        'reserva-12000000COP2026-12-26T15:10:00.000Ztest_integrity_secreto',
      ),
      'redirect-url': 'https://api.destrabe.test/payments/return/reserva-1',
    });
    expect(result).toEqual({
      gatewayPaymentId: 'reserva-1',
      redirectUrl: result.redirectUrl,
    });
    expect(result.redirectUrl).not.toContain(CONFIG.integritySecret);
    expect(result.redirectUrl).not.toContain(CONFIG.eventsSecret);
    expect(result.redirectUrl).not.toContain(CONFIG.privateKey);
  });
});

describe('WompiPaymentGateway.findTransactions (#237)', () => {
  const fetchMock = vi.fn();

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  function transaction(overrides: Record<string, unknown> = {}) {
    return {
      id: '15113-1766762000-00001',
      reference: 'reserva-1',
      amount_in_cents: 2000000,
      currency: 'COP',
      status: 'APPROVED',
      payment_method_type: 'NEQUI',
      ...overrides,
    };
  }

  function respond(status: number, body: unknown) {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
  }

  it('consulta la transacción por id con la llave privada en sandbox', async () => {
    respond(200, { data: transaction() });

    const found = await gateway.findTransactions({
      reference: 'reserva-1',
      transactionId: '15113-1766762000-00001',
    });

    expect(found).toEqual([
      {
        reference: 'reserva-1',
        transactionId: '15113-1766762000-00001',
        amount: 20000,
        currency: 'COP',
        status: 'CONFIRMED',
      },
    ]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      'https://sandbox.wompi.co/v1/transactions/15113-1766762000-00001',
    );
    expect(init.method ?? 'GET').toBe('GET');
    expect(init.headers).toMatchObject({
      Authorization: `Bearer ${CONFIG.privateKey}`,
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('cortar la consulta desde afuera corta la llamada a Wompi (#267)', async () => {
    respond(200, { data: transaction() });
    const outside = new AbortController();

    await gateway.findTransactions(
      { reference: 'reserva-1', transactionId: 'tx-1' },
      outside.signal,
    );
    outside.abort();

    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  });

  it('con la llave de producción consulta en producción', async () => {
    respond(200, { data: transaction() });
    const production = new WompiPaymentGateway({
      ...CONFIG,
      privateKey: 'prv_prod_llave-privada',
    });

    await production.findTransactions({
      reference: 'reserva-1',
      transactionId: 'tx-1',
    });

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://production.wompi.co/v1/transactions/tx-1',
    );
  });

  it('sin id busca por referencia y omite las pendientes y las ajenas', async () => {
    respond(200, {
      data: [
        transaction({ id: 'tx-1', status: 'DECLINED' }),
        transaction({ id: 'tx-2', status: 'PENDING' }),
        transaction({ id: 'tx-3', reference: 'reserva-otra' }),
      ],
    });

    const found = await gateway.findTransactions({ reference: 'reserva-1' });

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://sandbox.wompi.co/v1/transactions?reference=reserva-1',
    );
    expect(found).toEqual([
      expect.objectContaining({ transactionId: 'tx-1', status: 'FAILED' }),
    ]);
  });

  it('una transacción de otra referencia no se entrega', async () => {
    respond(200, { data: transaction({ reference: 'reserva-otra' }) });

    const found = await gateway.findTransactions({
      reference: 'reserva-1',
      transactionId: 'tx-1',
    });

    expect(found).toEqual([]);
  });

  it('una transacción que Wompi no encuentra no da resultados', async () => {
    respond(404, { error: { type: 'NOT_FOUND_ERROR' } });

    await expect(
      gateway.findTransactions({ reference: 'reserva-1', transactionId: 'x' }),
    ).resolves.toEqual([]);
  });

  it('el id se codifica en la dirección', async () => {
    respond(404, {});

    await gateway.findTransactions({
      reference: 'reserva-1',
      transactionId: '../payment_links',
    });

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://sandbox.wompi.co/v1/transactions/..%2Fpayment_links',
    );
  });

  it.each([
    ['un error de Wompi', () => respond(500, { error: 'boom' })],
    ['un cuerpo sin la forma esperada', () => respond(200, { data: 'x' })],
    [
      'centavos que no son pesos enteros',
      () => respond(200, { data: transaction({ amount_in_cents: 2000050 }) }),
    ],
    [
      'una red caída',
      () => {
        fetchMock.mockRejectedValue(new TypeError('fetch failed'));
        vi.stubGlobal('fetch', fetchMock);
      },
    ],
  ])('%s lanza un error de pasarela sin la llave', async (_name, arrange) => {
    arrange();

    const result = gateway.findTransactions({
      reference: 'reserva-1',
      transactionId: 'tx-1',
    });

    await expect(result).rejects.toBeInstanceOf(PaymentGatewayError);
    await result.catch((err: Error) => {
      expect(String(err.message)).not.toContain(CONFIG.privateKey);
    });
  });
});

describe('WompiPaymentGateway.processWebhook (#236)', () => {
  it('un aprobado firmado se entrega en pesos', async () => {
    await expect(
      gateway.processWebhook(signed({ status: 'APPROVED' })),
    ).resolves.toEqual({
      reference: 'reserva-1',
      transactionId: '1234-1610641025-49201',
      amount: 20000,
      currency: 'COP',
      status: 'CONFIRMED',
    });
  });

  it.each(['DECLINED', 'VOIDED', 'ERROR'])(
    '%s se entrega como rechazado',
    async (status) => {
      await expect(
        gateway.processWebhook(signed({ status })),
      ).resolves.toMatchObject({ status: 'FAILED' });
    },
  );

  it('la firma se acepta en minúsculas', async () => {
    const event = signed();
    event.signature.checksum = event.signature.checksum.toLowerCase();

    await expect(gateway.processWebhook(event)).resolves.toMatchObject({
      status: 'CONFIRMED',
    });
  });

  it('PENDING y otros eventos se ignoran', async () => {
    await expect(
      gateway.processWebhook(signed({ status: 'PENDING' })),
    ).resolves.toEqual({ status: 'ignored' });
    const token = signed();
    token.event = 'nequi_token.updated';
    token.signature.checksum = eventChecksum(token, CONFIG.eventsSecret)!;
    await expect(gateway.processWebhook(token)).resolves.toEqual({
      status: 'ignored',
    });
  });

  it('una firma con otro secreto responde 401', async () => {
    expect(await rejection(signed({}, 'test_events_otro'))).toEqual({
      status: 401,
      code: 'INVALID_SIGNATURE',
    });
  });

  it('cambiar un valor firmado después de firmar responde 401', async () => {
    const event = signed({ status: 'DECLINED' });
    event.data.transaction.status = 'APPROVED';

    expect(await rejection(event)).toEqual({
      status: 401,
      code: 'INVALID_SIGNATURE',
    });
  });

  it('sin firma responde 401', async () => {
    const { signature: _signature, ...event } = signed();

    expect(await rejection(event)).toEqual({
      status: 401,
      code: 'INVALID_SIGNATURE',
    });
  });

  it.each([
    'transaction.id',
    'transaction.status',
    'transaction.amount_in_cents',
  ])(
    'si la firma no cubre %s responde 401, aunque cuadre',
    async (property) => {
      const event = signed();
      event.signature.properties = event.signature.properties.filter(
        (p) => p !== property,
      );
      event.signature.checksum = eventChecksum(event, CONFIG.eventsSecret)!;

      expect(await rejection(event)).toEqual({
        status: 401,
        code: 'INVALID_SIGNATURE',
      });
    },
  );

  it('mover valores entre propiedades sin cambiar la cadena responde 401', async () => {
    const event = signed({ id: '15113-1766762000-00001' });
    const forged = {
      ...event,
      data: {
        p: '15113-',
        transaction: { ...event.data.transaction, id: '1766762000-00001' },
      },
      signature: {
        properties: ['p', ...event.signature.properties],
        checksum: event.signature.checksum,
      },
    };

    expect(await rejection(forged)).toEqual({
      status: 401,
      code: 'INVALID_SIGNATURE',
    });
  });

  it.each([
    [
      'en otro orden',
      ['transaction.status', 'transaction.id', 'transaction.amount_in_cents'],
    ],
    [
      'con una repetida',
      [
        'transaction.id',
        'transaction.id',
        'transaction.status',
        'transaction.amount_in_cents',
      ],
    ],
    [
      'con una de más',
      [
        'transaction.id',
        'transaction.status',
        'transaction.amount_in_cents',
        'transaction.reference',
      ],
    ],
  ])(
    'las propiedades firmadas %s responden 401, aunque cuadre',
    async (_caso, properties) => {
      const event = signed();
      event.signature.properties = properties;
      event.signature.checksum = eventChecksum(event, CONFIG.eventsSecret)!;

      expect(await rejection(event)).toEqual({
        status: 401,
        code: 'INVALID_SIGNATURE',
      });
    },
  );

  it('una lista enorme de propiedades se rechaza sin armar la cadena', async () => {
    const event = signed();
    const huge = 'x'.repeat(50_000);
    const forged = {
      ...event,
      data: { ...event.data, p: huge },
      signature: {
        properties: [
          ...Array.from({ length: 9_000 }, () => 'p'),
          ...event.signature.properties,
        ],
        checksum: event.signature.checksum,
      },
    };

    expect(await rejection(forged)).toEqual({
      status: 401,
      code: 'INVALID_SIGNATURE',
    });
  });

  it('un valor firmado demasiado largo responde 400', async () => {
    expect(await rejection(signed({ id: 'x'.repeat(256) }))).toEqual({
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('un cuerpo que no es un evento responde 400', async () => {
    expect(await rejection({ hola: 'mundo' })).toEqual({
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('centavos que no son pesos enteros responden 400', async () => {
    expect(await rejection(signed({ amount_in_cents: 2000050 }))).toEqual({
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  });
});

describe('getPaymentGateway con Wompi (#236)', () => {
  it('crea la pasarela de Wompi con las llaves del entorno', async () => {
    const original = { ...env };
    Object.assign(env, {
      PAYMENT_GATEWAY: 'wompi',
      WOMPI_PUBLIC_KEY: CONFIG.publicKey,
      WOMPI_INTEGRITY_SECRET: CONFIG.integritySecret,
      WOMPI_EVENTS_SECRET: CONFIG.eventsSecret,
      WOMPI_PRIVATE_KEY: CONFIG.privateKey,
      BETTER_AUTH_URL: 'https://api.destrabe.test/',
    });
    try {
      const result = await getPaymentGateway().initPayment({
        reference: 'reserva-1',
        amount: 20000,
        currency: 'COP',
        expiresAt: new Date('2026-12-26T15:10:00.000Z'),
      });
      expect(result.redirectUrl).toContain('public-key=pub_test_llave-publica');
      expect(
        new URL(result.redirectUrl!).searchParams.get('redirect-url'),
      ).toBe('https://api.destrabe.test/payments/return/reserva-1');
    } finally {
      Object.assign(env, original);
    }
  });
});
