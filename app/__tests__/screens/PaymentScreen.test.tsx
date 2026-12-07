import React from 'react';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import * as WebBrowser from 'expo-web-browser';
import { ClientStack } from '../../src/navigation/ClientStack';
import { featuresStore } from '../../src/stores/featuresStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
}));

const SERVICE = 'GET /services/s1';
const QUOTES = 'GET /services/s1/quotes';

const service = (payment = 'PENDING', status = 'ACTIVE'): Reply => [
  200,
  {
    id: 's1',
    type: 'BREAKDOWN',
    status,
    originLat: 10.4236,
    originLng: -75.5478,
    acceptedQuoteId: 'q1',
    payment: {
      id: 'p1',
      status: payment,
      amount: 95000,
      commission: 9500,
      operatorAmount: 85500,
    },
  },
];

const QUOTE_LIST: Reply = [
  200,
  [
    {
      id: 'q1',
      amount: 95000,
      estimatedMinutes: 25,
      note: null,
      operator: { truckType: 'Grúa de plataforma', licensePlate: 'TKM482' },
    },
  ],
];

/** Lo que responde la API al abrir Pago. */
const api = (svc: Reply = service(), extra: Record<string, Reply> = {}) =>
  fakeApi({ [SERVICE]: svc, [QUOTES]: QUOTE_LIST, ...extra });

const open = () =>
  render(
    <NavigationContainer
      initialState={{
        routes: [
          { name: 'Payment', params: { serviceId: 's1', paymentId: 'p1' } },
        ],
      }}
    >
      <ClientStack />
    </NavigationContainer>,
  );

const button = (name: string) => screen.getByRole('button', { name });

/** El cliente solo ve el total: ni la comisión ni lo que recibe el operador. */
const expectNoCommission = () =>
  expect(
    screen.queryByText(/comisión|para el operador|9\.500|85\.500/i),
  ).not.toBeOnTheScreen();

const demo = () => featuresStore.setState({ features: ['pagoSimulado'] });

afterEach(() => featuresStore.getState().reset());

describe('Pago · carga y resumen', () => {
  it('no ofrece pagar mientras carga', async () => {
    api('pending');
    await open();

    expect(screen.queryByRole('button', { name: /pagar/i })).toBeNull();
  });

  it('sin conexión lo dice y deja reintentar', async () => {
    api('offline');
    await open();
    expect(await screen.findByText('Sin conexión')).toBeOnTheScreen();

    api();
    await userEvent.press(button('Reintentar'));

    expect(await screen.findByText('Total a pagar')).toBeOnTheScreen();
  });

  it('si el servidor falla lo dice', async () => {
    api([500, { code: 'INTERNAL_ERROR' }]);
    await open();

    expect(
      await screen.findByText('No pudimos cargar el pago'),
    ).toBeOnTheScreen();
    expect(button('Reintentar')).toBeOnTheScreen();
  });

  it('muestra el total y el servicio, sin la comisión', async () => {
    api();
    await open();

    expect(await screen.findByText('Total a pagar')).toBeOnTheScreen();
    expect(screen.getByText('$95.000')).toBeOnTheScreen();
    expect(
      await screen.findByText('Avería · Grúa de plataforma'),
    ).toBeOnTheScreen();
    expectNoCommission();
  });

  it('en la demostración avisa que no se cobra', async () => {
    demo();
    api();
    await open();

    expect(
      await screen.findByText('No se cobra dinero.', { exact: false }),
    ).toBeOnTheScreen();
    expect(button('Simular pago aprobado')).toBeEnabled();
    expect(button('Simular rechazo')).toBeEnabled();
  });

  it('con MercadoPago explica a dónde va y ofrece pagar el total', async () => {
    api();
    await open();

    expect(
      await screen.findByText('Al tocar Pagar se abre MercadoPago', {
        exact: false,
      }),
    ).toBeOnTheScreen();
    expect(button('Pagar $95.000')).toBeEnabled();
    expect(screen.queryByText(/Simular/)).not.toBeOnTheScreen();
  });
});

describe('Pago · demostración y resultado', () => {
  const SIMULATE = 'POST /payments/p1/simulate';

  const simulate = async (choice: string, reply: Reply) => {
    demo();
    const sent = api(service(), { [SIMULATE]: reply });
    await open();
    await screen.findByText('Total a pagar');
    await userEvent.press(button(choice));
    return sent;
  };

  it('mientras se envía no deja repetirlo', async () => {
    await simulate('Simular pago aprobado', 'pending');

    expect(screen.getByText('Procesando el pago…')).toBeOnTheScreen();
    expect(screen.getByText('No cierre la app.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Simular/ })).toBeNull();
  });

  it('aprobado: confirma con el total pagado', async () => {
    const { calls, bodies } = await simulate('Simular pago aprobado', [
      200,
      { id: 'p1', status: 'CONFIRMED' },
    ]);

    expect(await screen.findByText('Pago confirmado')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Pagó $95.000. El operador ya puede completar el servicio.',
      ),
    ).toBeOnTheScreen();
    expect(bodies[calls.indexOf(SIMULATE)]).toEqual({ result: 'approved' });
    expectNoCommission();
  });

  it('rechazado: lo dice', async () => {
    await simulate('Simular rechazo', [200, { id: 'p1', status: 'FAILED' }]);

    expect(await screen.findByText('El pago fue rechazado')).toBeOnTheScreen();
    expect(
      screen.getByText('Puede intentarlo de nuevo o cancelar el servicio.'),
    ).toBeOnTheScreen();
  });

  it('si no se pudo enviar lo dice y deja repetirlo', async () => {
    await simulate('Simular pago aprobado', 'offline');

    expect(
      await screen.findByText('Sin conexión', { exact: false }),
    ).toBeOnTheScreen();
    expect(button('Simular pago aprobado')).toBeEnabled();
  });

  it('si el pago ya se había procesado, muestra cómo quedó', async () => {
    demo();
    api(service(), { [SIMULATE]: [409, { code: 'ALREADY_PROCESSED' }] });
    await open();
    await screen.findByText('Total a pagar');
    api(service('CONFIRMED'), {
      [SIMULATE]: [409, { code: 'ALREADY_PROCESSED' }],
    });

    await userEvent.press(button('Simular pago aprobado'));

    expect(await screen.findByText('Pago confirmado')).toBeOnTheScreen();
  });

  it('desde el resultado vuelve al servicio', async () => {
    api(service('CONFIRMED'));
    await open();
    await screen.findByText('Pago confirmado');

    await userEvent.press(button('Volver al servicio'));

    expect(await screen.findByText('Cotización aceptada')).toBeOnTheScreen();
  });

  it('con el servicio cancelado no ofrece pagar', async () => {
    api(service('FAILED', 'CANCELLED'));
    await open();

    expect(
      await screen.findByText('Este servicio fue cancelado'),
    ).toBeOnTheScreen();
    expect(screen.getByText('No hay nada que pagar.')).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: /pagar|Cancelar servicio/i }),
    ).toBeNull();
  });
});

describe('Pago · MercadoPago', () => {
  const INIT = 'POST /payments/p1/init';
  const URL = 'https://mp.example/checkout';
  const STARTED: Reply = [200, { gatewayPaymentId: 'pref1', redirectUrl: URL }];

  const pay = async (reply: Reply = STARTED) => {
    api(service(), { [INIT]: reply });
    await open();
    await screen.findByText('Total a pagar');
    await userEvent.press(button('Pagar $95.000'));
  };

  const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('mientras abre MercadoPago no deja repetirlo', async () => {
    await pay('pending');

    expect(button('Abriendo MercadoPago…')).toBeDisabled();
  });

  it('abre el pago y al volver lo está verificando', async () => {
    await pay();

    expect(await screen.findByText('Verificando el pago…')).toBeOnTheScreen();
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(URL);
  });

  it.each([
    ['CONFIRMED', 'Pago confirmado'],
    ['FAILED', 'El pago fue rechazado'],
  ])('muestra el resultado %s', async (status, title) => {
    jest.useFakeTimers();
    await pay();
    await screen.findByText('Verificando el pago…');

    api(service(status));
    await wait(3000);

    expect(await screen.findByText(title)).toBeOnTheScreen();
  });

  it('a los 5 minutos dice que sigue pendiente, sin cobrar otra vez', async () => {
    jest.useFakeTimers();
    await pay();
    await screen.findByText('Verificando el pago…');
    await wait(5 * 60 * 1000);

    expect(
      await screen.findByText('El pago sigue pendiente'),
    ).toBeOnTheScreen();
    expect(button('Volver al servicio')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /pagar|Reintentar/i })).toBe(
      null,
    );

    const { calls } = api(service());
    await userEvent.press(button('Consultar de nuevo'));
    expect(calls).toEqual([SERVICE]);
    expect(screen.getByText('El pago sigue pendiente')).toBeOnTheScreen();

    api(service('CONFIRMED'));
    await userEvent.press(button('Consultar de nuevo'));
    expect(await screen.findByText('Pago confirmado')).toBeOnTheScreen();
  });

  it('si no puede consultar de nuevo lo dice', async () => {
    jest.useFakeTimers();
    await pay();
    await screen.findByText('Verificando el pago…');
    await wait(5 * 60 * 1000);
    await screen.findByText('El pago sigue pendiente');

    api('offline');
    await userEvent.press(button('Consultar de nuevo'));

    expect(
      await screen.findByText('Sin conexión', { exact: false }),
    ).toBeOnTheScreen();
    expect(button('Consultar de nuevo')).toBeEnabled();
  });

  it.each<[string, Reply, string]>([
    [
      'MercadoPago no responde',
      [502, { code: 'MERCADOPAGO_ERROR' }],
      'No pudimos comunicarnos con MercadoPago. Inténtelo en unos minutos.',
    ],
    [
      'no llega la dirección de pago',
      [200, { gatewayPaymentId: 'pref1' }],
      'Inténtelo en unos minutos.',
    ],
  ])('si %s, lo dice y deja reintentar', async (_case, reply, message) => {
    await pay(reply);

    expect(
      await screen.findByText('No pudimos iniciar el pago.', {
        exact: false,
      }),
    ).toBeOnTheScreen();
    expect(screen.getByText(message, { exact: false })).toBeOnTheScreen();
    expect(button('Pagar $95.000')).toBeEnabled();
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  });
});

describe('Pago · rechazado: reintentar o cancelar', () => {
  const RETRY = 'POST /payments/p1/retry';
  const CANCEL = 'PATCH /services/s1/status';
  const TITLE = '¿Cancelar el servicio?';
  const CONFIRM = 'Sí, cancelar el servicio';
  const RETRIED: Reply = [200, { id: 'p1', status: 'PENDING' }];

  const rejected = async (extra: Record<string, Reply> = {}) => {
    const sent = api(service('FAILED'), extra);
    await open();
    await screen.findByText('El pago fue rechazado');
    return sent;
  };

  it('reintenta, aprueba y queda confirmado', async () => {
    demo();
    const { calls } = await rejected({
      [RETRY]: RETRIED,
      'POST /payments/p1/simulate': [200, { id: 'p1', status: 'CONFIRMED' }],
    });

    await userEvent.press(button('Reintentar el pago'));
    expect(await screen.findByText('Total a pagar')).toBeOnTheScreen();
    await userEvent.press(button('Simular pago aprobado'));

    expect(await screen.findByText('Pago confirmado')).toBeOnTheScreen();
    expect(calls).toContain(RETRY);
  });

  it('con MercadoPago el reintento vuelve a ofrecer pagar', async () => {
    await rejected({ [RETRY]: RETRIED });

    await userEvent.press(button('Reintentar el pago'));

    expect(
      await screen.findByRole('button', { name: 'Pagar $95.000' }),
    ).toBeEnabled();
  });

  it('mientras reintenta no deja repetir ni cancelar', async () => {
    await rejected({ [RETRY]: 'pending' });

    await userEvent.press(button('Reintentar el pago'));

    expect(button('Reintentar el pago')).toBeDisabled();
    expect(button('Cancelar servicio')).toBeDisabled();
  });

  it.each<[string, Reply, string]>([
    ['no hay conexión', 'offline', 'Sin conexión'],
    [
      'el reintento no está disponible',
      [404, { code: 'NOT_FOUND' }],
      'No pudimos reintentar el pago.',
    ],
  ])('si %s, lo dice', async (_case, reply, message) => {
    await rejected({ [RETRY]: reply });

    await userEvent.press(button('Reintentar el pago'));

    expect(
      await screen.findByText(message, { exact: false }),
    ).toBeOnTheScreen();
  });

  it('si el pago ya no está rechazado, muestra cómo quedó', async () => {
    const extra: Record<string, Reply> = {
      [RETRY]: [409, { code: 'ALREADY_PROCESSED' }],
    };
    await rejected(extra);
    api(service('CONFIRMED'), extra);

    await userEvent.press(button('Reintentar el pago'));

    expect(await screen.findByText('Pago confirmado')).toBeOnTheScreen();
  });

  it('cancelar pide confirmación y "Volver" no envía nada', async () => {
    const { calls } = await rejected();

    await userEvent.press(button('Cancelar servicio'));
    expect(screen.getByText(TITLE)).toBeOnTheScreen();
    await userEvent.press(button('Volver'));

    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    expect(calls).not.toContain(CANCEL);
  });

  it('al confirmar cancela y abre el servicio cancelado', async () => {
    const extra: Record<string, Reply> = { [CANCEL]: [200, {}] };
    await rejected(extra);
    await userEvent.press(button('Cancelar servicio'));
    const { calls, bodies } = api(service('FAILED', 'CANCELLED'), extra);

    await userEvent.press(button(CONFIRM));

    expect(await screen.findByText('Cancelado')).toBeOnTheScreen();
    expect(screen.getByText('Este servicio fue cancelado.')).toBeOnTheScreen();
    expect(bodies[calls.indexOf(CANCEL)]).toEqual({ status: 'CANCELLED' });
  });

  it('si no se pudo cancelar lo dice y sigue en el pago', async () => {
    await rejected({ [CANCEL]: [409, { code: 'INVALID_TRANSITION' }] });
    await userEvent.press(button('Cancelar servicio'));

    await userEvent.press(button(CONFIRM));

    expect(
      await screen.findByText(
        'Esta acción ya no está disponible para el servicio.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    expect(button('Cancelar servicio')).toBeEnabled();
  });
});
