import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { ClientStack } from '../../src/navigation/ClientStack';
import { featuresStore } from '../../src/stores/featuresStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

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
