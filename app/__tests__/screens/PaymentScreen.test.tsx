import React from 'react';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import * as WebBrowser from 'expo-web-browser';
import { ClientStack } from '../../src/navigation/ClientStack';
import { featuresStore } from '../../src/stores/featuresStore';
import { syncServerClock } from '../../src/lib/serverClock';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
}));

const SERVICE = 'GET /services/s1';
const QUOTES = 'GET /services/s1/quotes';
const INIT = 'POST /payments/p1/init';
const RETRY = 'POST /payments/p1/retry';
const SIMULATE = 'POST /payments/p1/simulate';
const CANCEL = 'PATCH /services/s1/status';
const WOMPI = 'https://checkout.example/p/';
const STARTED: Reply = [200, { gatewayPaymentId: 'r1', redirectUrl: WOMPI }];
const RETRIED: Reply = [200, { id: 'p1', status: 'PENDING' }];

const MINUTE = 60_000;
const inTime = (ms: number) => new Date(Date.now() + ms).toISOString();

interface Shape {
  status?: string;
  payment?: string;
  dueAt?: string;
  headers?: Record<string, string>;
}

const service = ({
  status = 'AWAITING_PAYMENT',
  payment = 'PENDING',
  dueAt = inTime(9 * MINUTE),
  headers = {},
}: Shape = {}): Reply => [
  200,
  {
    id: 's1',
    type: 'BREAKDOWN',
    status,
    originLat: 10.4236,
    originLng: -75.5478,
    createdAt: new Date(2026, 8, 30, 8, 0).toISOString(),
    acceptedQuoteId: status === 'QUOTED' ? null : 'q1',
    operator: status === 'QUOTED' ? null : { truckType: 'Grúa de plataforma' },
    payment: {
      id: 'p1',
      status: payment,
      amount: 95000,
      commission: 9500,
      operatorAmount: 85500,
      dueAt,
    },
  },
  headers,
];

const api = (svc: Reply = service(), extra: Record<string, Reply> = {}) =>
  fakeApi({
    [SERVICE]: svc,
    [QUOTES]: [200, []],
    'GET /services/s1/cancellation': 'pending',
    'GET /services/s1/no-show': 'pending',
    ...extra,
  });

const open = () =>
  render(
    <NavigationContainer
      initialState={{
        routes: [{ name: 'Payment', params: { serviceId: 's1' } }],
      }}
    >
      <ClientStack />
    </NavigationContainer>,
  );

const button = (name: string) => screen.getByRole('button', { name });
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const press = (name: string) => user().press(button(name));
const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
const demo = () => featuresStore.setState({ features: ['pagoSimulado'] });
const ready = () => screen.findByText('Reserva a pagar ahora');
const PAY = 'Pagar reserva $9.500';
const GIVE_UP = 'Cancelar solicitud, sin costo';

beforeEach(() => {
  jest.useFakeTimers();
  syncServerClock(new Date().toISOString());
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
  featuresStore.getState().reset();
});

describe('Pagar la reserva · carga y resumen', () => {
  it('no ofrece pagar mientras carga', async () => {
    api('pending');
    await open();

    expect(screen.queryByRole('button', { name: /pagar/i })).toBeNull();
  });

  it('sin conexión lo dice y se recupera sola', async () => {
    api('offline');
    await open();
    expect(await screen.findByText('Sin conexión')).toBeOnTheScreen();
    expect(button('Reintentar')).toBeOnTheScreen();

    api();
    await wait(3000);

    expect(await ready()).toBeOnTheScreen();
  });

  it('si el servidor falla lo dice y deja reintentar', async () => {
    api([500, { code: 'INTERNAL_ERROR' }]);
    await open();
    expect(
      await screen.findByText('No pudimos cargar el pago'),
    ).toBeOnTheScreen();

    api();
    await press('Reintentar');

    expect(await ready()).toBeOnTheScreen();
  });

  it('muestra el desglose, a quién le paga y con qué', async () => {
    api();
    await open();
    await ready();

    expect(screen.getByText('Avería · Grúa de plataforma')).toBeOnTheScreen();
    expect(screen.getByText('Por confirmar')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'La recibe Destrabe. Hace parte del precio, no es un recargo.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Precio de la grúa')).toBeOnTheScreen();
    expect(screen.getByText('$95.000')).toBeOnTheScreen();
    expect(screen.getByText('Le paga al operador, directo')).toBeOnTheScreen();
    expect(screen.getByText('$85.500')).toBeOnTheScreen();
    expect(
      screen.getByText(/Nequi, PSE, Bancolombia, Daviplata o tarjeta/),
    ).toBeOnTheScreen();
    expect(button(PAY)).toBeEnabled();
    expect(screen.queryByText(/comisión|Simular/i)).not.toBeOnTheScreen();
  });
});

describe('Pagar la reserva · cuenta regresiva', () => {
  beforeEach(() => jest.setSystemTime(new Date(2026, 11, 25, 15, 46, 0)));

  it('sale de la hora límite y baja cada segundo', async () => {
    api(service({ dueAt: inTime(10 * MINUTE) }));
    await open();
    expect(await screen.findByText('10:00')).toBeOnTheScreen();
    expect(screen.getByText('Vence a las 3:56 p. m.')).toBeOnTheScreen();

    await wait(1000);

    expect(screen.getByText('9:59')).toBeOnTheScreen();
  });

  it('al volver a la app muestra el tiempo que queda de verdad', async () => {
    api(service({ dueAt: inTime(9 * MINUTE) }));
    await open();
    await screen.findByText('9:00');

    jest.setSystemTime(Date.now() + 6 * MINUTE - 1000);
    await wait(1000);

    expect(screen.getByText('3:00')).toBeOnTheScreen();
  });

  it('con el reloj del teléfono adelantado usa la hora del servidor', async () => {
    const server = Date.now() - 7 * MINUTE;
    api(
      service({
        dueAt: new Date(server + 8 * MINUTE).toISOString(),
        headers: { date: new Date(server).toUTCString() },
      }),
    );
    await open();

    expect(await screen.findByText('8:00')).toBeOnTheScreen();
    expect(button(PAY)).toBeEnabled();
  });

  it('con menos de 2 minutos dice qué pasa si vence', async () => {
    api(service({ dueAt: inTime(2 * MINUTE + 1000) }));
    await open();
    await screen.findByText('2:01');
    expect(screen.queryByText(/el operador queda libre/)).toBeNull();

    await wait(2000);

    expect(screen.getByText('1:59')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Vence a las 3:48 p. m. Si vence, el operador queda libre.',
      ),
    ).toBeOnTheScreen();
  });
});

describe('Pagar la reserva · Wompi', () => {
  const pay = async (reply: Reply = STARTED) => {
    const sent = api(service(), { [INIT]: reply });
    await open();
    await ready();
    await press(PAY);
    return sent;
  };
  const verifying = () => screen.findByText('Verificando el pago…');

  it('mientras abre no deja repetir ni cancelar', async () => {
    await pay('pending');

    expect(button('Abriendo Wompi…')).toBeDisabled();
    expect(button(GIVE_UP)).toBeDisabled();
  });

  it('abre el pago y al volver lo está verificando', async () => {
    await pay();

    expect(await verifying()).toBeOnTheScreen();
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(WOMPI);
    expect(screen.queryByText(PAY)).not.toBeOnTheScreen();
  });

  it('puede volver a abrir Wompi', async () => {
    const { calls } = await pay();
    await verifying();

    await press('Volver a abrir Wompi');

    expect(calls.filter((c) => c === INIT)).toHaveLength(2);
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(2);
  });

  it('confirmado: abre el detalle', async () => {
    await pay();
    await verifying();

    api(service({ status: 'ACTIVE', payment: 'CONFIRMED' }));
    await wait(3000);

    expect(await screen.findByText('Activo')).toBeOnTheScreen();
  });

  it('se entera aunque no haya abierto Wompi en esta pantalla', async () => {
    api();
    await open();
    await ready();

    api(service({ status: 'ACTIVE', payment: 'CONFIRMED' }));
    await wait(3000);

    expect(await screen.findByText('Activo')).toBeOnTheScreen();
  });

  it('rechazado: lo dice y el reintento abre otro intento', async () => {
    await pay();
    await verifying();
    const { calls } = api(service({ payment: 'FAILED' }), {
      [RETRY]: RETRIED,
      [INIT]: STARTED,
    });
    await wait(3000);
    expect(
      await screen.findByText(
        'Wompi rechazó el pago. No se le cobró nada. Puede intentarlo otra vez, con el mismo medio o con otro, mientras no venza el plazo.',
      ),
    ).toBeOnTheScreen();

    await press('Reintentar el pago');

    expect(await verifying()).toBeOnTheScreen();
    expect(calls.indexOf(RETRY)).toBeLessThan(calls.indexOf(INIT));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(2);
  });

  it.each<[string, Reply, string]>([
    [
      'no hay conexión',
      'offline',
      'No pudimos abrir Wompi. Revise su internet e inténtelo de nuevo. El plazo sigue corriendo.',
    ],
    [
      'la pasarela no responde',
      [502, { code: 'PAYMENT_GATEWAY_ERROR' }],
      'No pudimos abrir Wompi. No pudimos comunicarnos con la pasarela de pagos. Inténtelo en unos minutos. El plazo sigue corriendo.',
    ],
    [
      'no llega la dirección de pago',
      [200, { gatewayPaymentId: 'r1' }],
      'No pudimos abrir Wompi. Inténtelo de nuevo. El plazo sigue corriendo.',
    ],
  ])('si %s, lo dice y deja reintentar', async (_case, reply, message) => {
    await pay(reply);

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(button(PAY)).toBeEnabled();
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  });

  it('una consulta vieja no pisa el reintento', async () => {
    let answer = (_reply: [number, unknown]) => {};
    api(service({ payment: 'FAILED' }), {
      [RETRY]: RETRIED,
      [INIT]: 'pending',
    });
    await open();
    await screen.findByText(/Wompi rechazó el pago/);
    const old = new Promise<[number, unknown]>((resolve) => {
      answer = resolve;
    });
    api(old, { [RETRY]: RETRIED, [INIT]: 'pending' });
    await wait(3000);
    await press('Reintentar el pago');
    expect(screen.queryByText(/Wompi rechazó el pago/)).toBeNull();

    await act(async () =>
      answer(service({ payment: 'FAILED' }) as [number, unknown]),
    );

    expect(screen.queryByText(/Wompi rechazó el pago/)).toBeNull();
  });
});

describe('Pagar la reserva · se acaba el tiempo', () => {
  const released = (dueAt: string) =>
    service({ status: 'QUOTED', payment: 'FAILED', dueAt });

  it('vencido: dice que vuelve a recibir cotizaciones y las abre', async () => {
    const dueAt = inTime(5000);
    api(service({ dueAt }));
    await open();
    await ready();
    api(released(dueAt));
    await wait(6000);

    expect(
      await screen.findByText('Se venció el plazo para pagar'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'No se le cobró nada. El operador quedó libre y su solicitud volvió a recibir cotizaciones: no tiene que pedir otra.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Avería · Grúa de plataforma')).toBeOnTheScreen();
    expect(screen.getByText('Cotizado')).toBeOnTheScreen();

    await press('Ver cotizaciones');

    expect(await screen.findByText('10.4236, -75.5478')).toBeOnTheScreen();
  });

  it('si alcanzó a abrir Wompi no afirma que no se le cobró', async () => {
    const dueAt = inTime(8000);
    api(service({ dueAt }), { [INIT]: STARTED });
    await open();
    await ready();
    await press(PAY);
    await screen.findByText('Verificando el pago…');
    api(released(dueAt));
    await wait(9000);

    expect(
      await screen.findByText('Se venció el plazo para pagar'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/No se le cobró nada/)).toBeNull();
    expect(
      screen.getByText(/Si alcanzó a pagar, ese pago queda para devolución/),
    ).toBeOnTheScreen();
  });

  it('cumplido el plazo, mientras el servidor lo libera, no ofrece pagar', async () => {
    api(service({ dueAt: inTime(2000) }));
    await open();
    await ready();

    await wait(3000);

    expect(screen.getByText('0:00')).toBeOnTheScreen();
    expect(screen.getByText('Se cumplió el plazo')).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: /pagar|cancelar/i }),
    ).toBeNull();
  });

  it('si el operador se retira antes, lo dice', async () => {
    api();
    await open();
    await ready();
    api(released(inTime(8 * MINUTE)));
    await wait(3000);

    expect(await screen.findByText('El operador se retiró')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'No se le cobró nada. Su solicitud volvió a recibir cotizaciones y puede aceptar otra.',
      ),
    ).toBeOnTheScreen();
    expect(button('Ver cotizaciones')).toBeOnTheScreen();
  });

  it('con el servicio cancelado no ofrece pagar', async () => {
    api(service({ status: 'CANCELLED', payment: 'FAILED' }));
    await open();

    expect(
      await screen.findByText('Este servicio fue cancelado'),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: /pagar|cancelar/i }),
    ).toBeNull();
  });
});

describe('Pagar la reserva · demostración', () => {
  const simulate = async (choice: string, reply: Reply) => {
    demo();
    const sent = api(service(), { [SIMULATE]: reply });
    await open();
    await ready();
    await press(choice);
    return sent;
  };

  it('avisa que no se cobra y no habla de Wompi', async () => {
    demo();
    api();
    await open();
    await ready();

    expect(screen.getByText(/No se cobra dinero\./)).toBeOnTheScreen();
    expect(screen.queryByText(/Wompi/)).not.toBeOnTheScreen();
    expect(button('Simular pago aprobado')).toBeEnabled();
    expect(button('Simular rechazo')).toBeEnabled();
    expect(button(GIVE_UP)).toBeEnabled();
  });

  it('mientras se envía no deja repetirlo', async () => {
    await simulate('Simular pago aprobado', 'pending');

    expect(screen.getByText('Procesando el pago…')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Simular/ })).toBeNull();
  });

  it('aprobado: abre el detalle', async () => {
    demo();
    api(service(), { [SIMULATE]: 'pending' });
    await open();
    await ready();
    const { bodies, calls } = api(
      service({ status: 'ACTIVE', payment: 'CONFIRMED' }),
      { [SIMULATE]: [200, { id: 'p1', status: 'CONFIRMED' }] },
    );

    await press('Simular pago aprobado');

    expect(await screen.findByText('Activo')).toBeOnTheScreen();
    expect(bodies[calls.indexOf(SIMULATE)]).toEqual({ result: 'approved' });
  });

  it('rechazado: lo dice y deja reintentar', async () => {
    await simulate('Simular rechazo', [200, { id: 'p1', status: 'FAILED' }]);
    expect(
      await screen.findByText(/El pago fue rechazado\. No se le cobró nada/),
    ).toBeOnTheScreen();
    api(service(), { [RETRY]: RETRIED });

    await press('Reintentar el pago');

    expect(
      await screen.findByRole('button', { name: 'Simular pago aprobado' }),
    ).toBeEnabled();
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  });

  it('si no se pudo enviar lo dice y deja repetirlo', async () => {
    await simulate('Simular pago aprobado', 'offline');

    expect(await screen.findByText(/Sin conexión/)).toBeOnTheScreen();
    expect(button('Simular pago aprobado')).toBeEnabled();
  });
});

describe('Pagar la reserva · cancelar', () => {
  const TITLE = '¿Cancelar la solicitud?';
  const CONFIRM = 'Sí, cancelar la solicitud';

  const ask = async (extra: Record<string, Reply> = {}) => {
    const sent = api(service(), extra);
    await open();
    await ready();
    await press(GIVE_UP);
    return sent;
  };

  it('pide confirmación y "Seguir con el pago" no envía nada', async () => {
    const { calls } = await ask();
    expect(screen.getByText(TITLE)).toBeOnTheScreen();
    expect(
      screen.getByText(
        'No tiene costo porque todavía no ha pagado la reserva. El operador queda libre y la solicitud se cierra.',
      ),
    ).toBeOnTheScreen();

    await press('Seguir con el pago');

    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    expect(calls).not.toContain(CANCEL);
  });

  it('al confirmar cancela y abre el servicio cancelado', async () => {
    await ask();
    const { calls, bodies } = api(
      service({ status: 'CANCELLED', payment: 'FAILED' }),
      { [CANCEL]: [200, {}] },
    );

    await press(CONFIRM);

    expect(await screen.findByText('Cancelado')).toBeOnTheScreen();
    expect(bodies[calls.indexOf(CANCEL)]).toEqual({ status: 'CANCELLED' });
  });

  it('si no se pudo cancelar lo dice y sigue en el pago', async () => {
    await ask({ [CANCEL]: [409, { code: 'INVALID_TRANSITION' }] });

    await press(CONFIRM);

    expect(
      await screen.findByText(
        'Esta acción ya no está disponible para el servicio.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    expect(button(GIVE_UP)).toBeEnabled();
  });
});
