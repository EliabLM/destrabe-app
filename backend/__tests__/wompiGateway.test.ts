import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  WompiPaymentGateway,
  eventChecksum,
  integritySignature,
} from '../src/services/wompiGateway';
import { getPaymentGateway } from '../src/services/paymentFactory';
import { env } from '../src/lib/env';

const PUBLISHED_INTEGRITY_SECRET =
  'prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6';
const PUBLISHED_EVENTS_SECRET = 'prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z';
const PUBLISHED_EVENT_CHAIN =
  '1234-1610641025-49201APPROVED44900001530291411prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z';

const CONFIG = {
  publicKey: 'pub_test_llave-publica',
  integritySecret: 'test_integrity_secreto',
  eventsSecret: 'test_events_secreto',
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
    });
    expect(result).toEqual({
      gatewayPaymentId: 'reserva-1',
      redirectUrl: result.redirectUrl,
    });
    expect(result.redirectUrl).not.toContain(CONFIG.integritySecret);
    expect(result.redirectUrl).not.toContain(CONFIG.eventsSecret);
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
    });
    try {
      const result = await getPaymentGateway().initPayment({
        reference: 'reserva-1',
        amount: 20000,
        currency: 'COP',
        expiresAt: new Date('2026-12-26T15:10:00.000Z'),
      });
      expect(result.redirectUrl).toContain('public-key=pub_test_llave-publica');
    } finally {
      Object.assign(env, original);
    }
  });
});
