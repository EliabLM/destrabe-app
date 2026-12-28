import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { Linking } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { OperatorTabs } from '../../src/navigation/OperatorTabs';
import { featuresStore } from '../../src/stores/featuresStore';
import { syncServerClock } from '../../src/lib/serverClock';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: async () => ({ granted: false }),
}));

const LIST = 'GET /api/operator/services';
const DETAIL = 'GET /services/s1';
const COMPLETE = 'PATCH /services/s1/status';

const active = (status: string): Reply => [
  200,
  {
    items: [
      {
        id: 's1',
        type: 'TRANSFER',
        status: 'ACTIVE',
        originLat: 10.4236,
        originLng: -75.5478,
        originAddress: null,
        destLat: 10.39,
        destLng: -75.48,
        destAddress: 'Taller El Bosque',
        description: 'No prende',
        vehicleType: 'MOTORCYCLE',
        vehicleDescription: 'Yamaha NMAX',
        createdAt: '2026-12-07T10:00:00.000Z',
        client: { name: 'Ana Ruiz', phoneNumber: '+573001112233' },
        payment: { status, amount: 95000 },
      },
    ],
    nextCursor: null,
  },
];
const detail = (status: string, references = {}): Reply => [
  200,
  {
    id: 's1',
    status: 'ACTIVE',
    ...references,
    payment: {
      id: 'p1',
      status,
      amount: 95000,
      commission: 9500,
      operatorAmount: 85500,
    },
  },
];

const waitingItem = {
  id: 's2',
  type: 'BREAKDOWN',
  status: 'AWAITING_PAYMENT',
  originLat: 10.424,
  originLng: -75.548,
  originAddress: null,
  destLat: null,
  destLng: null,
  destAddress: null,
  description: 'Carro varado',
  vehicleType: 'CAR',
  vehicleDescription: 'Chevrolet Spark',
  createdAt: '2026-12-25T20:40:00.000Z',
  client: { name: null, phoneNumber: null },
  payment: { status: 'PENDING', amount: 95000 },
};

const api = (status = 'CONFIRMED', routes: Record<string, Reply> = {}) =>
  fakeApi({
    'GET /api/me': [200, { operatorProfile: { available: true } }],
    [LIST]: active(status),
    [DETAIL]: detail(status),
    ...routes,
  });

async function open() {
  await render(
    <NavigationContainer>
      <OperatorTabs />
    </NavigationContainer>,
  );
  await userEvent.press(screen.getByRole('tab', { name: 'Activo' }));
}

const button = (name: string) => screen.getByRole('button', { name });
const complete = () => button('Marcar completado');
const READY = 'Pago confirmado. Ya puede salir.';
const LEAVE = 'No puedo ir: cancelar';
const HINT = 'Podrá completarlo cuando el pago esté confirmado.';

describe('Servicio activo', () => {
  beforeEach(() => {
    featuresStore.setState({ features: ['serviciosOperador'] });
  });

  it('muestra el vehículo antes y después del pago', async () => {
    api('PENDING', {
      [LIST]: [200, { items: [waitingItem], nextCursor: null }],
      'GET /services/s2': [200, { id: 's2', status: 'AWAITING_PAYMENT' }],
    });
    await open();

    expect(
      await screen.findByText('Automóvil · Chevrolet Spark'),
    ).toBeVisible();
  });

  it('muestra cliente, lugar, pago y lo que recibe', async () => {
    api();
    await open();
    expect(await screen.findByText('Moto · Yamaha NMAX')).toBeVisible();

    expect(await screen.findByText('Ana Ruiz')).toBeVisible();
    expect(screen.getByText('300 111 2233')).toBeVisible();
    expect(screen.getByText('Traslado')).toBeVisible();
    expect(screen.getByText('Ubicación exacta')).toBeVisible();
    expect(screen.getByText('10.4236, -75.5478')).toBeVisible();
    expect(screen.getByText('Taller El Bosque')).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent(READY);
    expect(screen.getByText('Se actualiza sola')).toBeVisible();
    expect(screen.getByText('Recibe del cliente')).toBeVisible();
    expect(screen.getByText('$85.500')).toBeVisible();
    expect(screen.getByText('Precio')).toBeVisible();
    expect(screen.getByText('$95.000')).toBeVisible();
    expect(screen.getByText('Comisión')).toBeVisible();
    expect(screen.getByText('$9.500')).toBeVisible();
    expect(screen.getAllByText('Servicio activo')).toHaveLength(1);
    expect(complete()).toBeEnabled();
    expect(screen.queryByText(HINT)).not.toBeOnTheScreen();
  });

  it('muestra el punto de referencia de cada punto con la reserva pagada', async () => {
    api('CONFIRMED', {
      [DETAIL]: detail('CONFIRMED', {
        originReference: 'Frente a la bomba Terpel',
        destReference: 'Taller Los Hermanos',
      }),
    });
    await open();

    expect(await screen.findByText('«Frente a la bomba Terpel»')).toBeVisible();
    expect(screen.getByText('«Taller Los Hermanos»')).toBeVisible();
  });

  it('sin referencias no muestra comillas vacías', async () => {
    api();
    await open();
    await screen.findByText('Ana Ruiz');

    expect(screen.queryByText('«»')).not.toBeOnTheScreen();
  });

  it('no falla si el servidor no manda el cliente ni las direcciones', async () => {
    const [, body] = active('CONFIRMED') as [number, { items: object[] }];
    const masked = {
      ...body.items[0],
      originAddress: null,
      destAddress: null,
      client: { name: null, phoneNumber: null },
    };
    api('CONFIRMED', {
      [LIST]: [200, { items: [masked], nextCursor: null }],
    });
    await open();

    expect(await screen.findByText('Traslado')).toBeVisible();
    expect(screen.queryByText('Ana Ruiz')).not.toBeOnTheScreen();
    expect(screen.queryByText('Taller El Bosque')).not.toBeOnTheScreen();
    expect(screen.getByText('Cliente')).toBeVisible();
    expect(button('Llamar')).toBeDisabled();
  });

  it('llama al cliente y abre la ruta', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    api();
    await open();
    await screen.findByText('Ana Ruiz');

    await userEvent.press(button('Llamar'));
    await userEvent.press(button('Cómo llegar'));

    expect(openURL.mock.calls).toEqual([
      ['tel:+573001112233'],
      ['https://www.google.com/maps/dir/?api=1&destination=10.4236%2C-75.5478'],
    ]);
    openURL.mockRestore();
  });

  it('con uno activo y otro por confirmar muestra el activo', async () => {
    api('CONFIRMED', {
      [LIST]: [
        200,
        {
          items: [
            waitingItem,
            ...(active('CONFIRMED') as [number, { items: object[] }])[1].items,
          ],
          nextCursor: null,
        },
      ],
    });
    await open();

    expect(await screen.findByText('Ana Ruiz')).toBeVisible();
    expect(screen.queryByText('Por confirmar')).not.toBeOnTheScreen();
  });

  it('con el pago pendiente no deja completar', async () => {
    api('PENDING');
    await open();

    expect(await screen.findByText('Pago pendiente')).toBeVisible();
    expect(complete()).toBeDisabled();
    expect(screen.getByText(HINT)).toBeVisible();
    expect(screen.queryByText(LEAVE)).not.toBeOnTheScreen();
  });

  it('mientras consulta muestra la carga', async () => {
    api('CONFIRMED', { [LIST]: 'pending' });
    await open();

    expect(await screen.findByLabelText('Cargando')).toBeOnTheScreen();
  });

  it('sin servicio activo lo dice y lleva a Cercanos', async () => {
    api('CONFIRMED', { [LIST]: [200, { items: [], nextCursor: null }] });
    await open();
    expect(
      await screen.findByText('No tiene un servicio activo'),
    ).toBeVisible();

    await userEvent.press(
      screen.getByRole('button', { name: 'Ver servicios cercanos' }),
    );

    expect(screen.getByRole('tab', { name: 'Cercanos' })).toBeSelected();
  });

  it('si no carga, permite reintentar', async () => {
    api('CONFIRMED', { [DETAIL]: 'offline' });
    await open();
    expect(
      await screen.findByText(
        'Sin conexión. Revise su internet e inténtelo de nuevo.',
      ),
    ).toBeVisible();

    api();
    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Ana Ruiz')).toBeVisible();
  });

  it('sin la lista de servicios habilitada lo dice', async () => {
    featuresStore.setState({ features: [] });
    api();
    await open();

    expect(
      await screen.findByText(
        'La lista de servicios no está disponible todavía.',
      ),
    ).toBeVisible();
  });

  it('al completar lo confirma y vuelve a consultar', async () => {
    api('CONFIRMED', { [COMPLETE]: [200, {}] });
    await open();
    await screen.findByText('Ana Ruiz');

    await userEvent.press(complete());

    expect(await screen.findByText('Servicio completado')).toBeVisible();
    api('CONFIRMED', { [LIST]: [200, { items: [], nextCursor: null }] });
    await userEvent.press(screen.getByRole('button', { name: 'Listo' }));
    expect(
      await screen.findByText('No tiene un servicio activo'),
    ).toBeVisible();
  });

  it('si no se pudo completar, avisa y conserva el servicio', async () => {
    api('CONFIRMED', { [COMPLETE]: [409, { code: 'PAYMENT_PENDING' }] });
    await open();
    await screen.findByText('Ana Ruiz');

    await userEvent.press(complete());

    expect(await screen.findByText(/El pago debe confirmarse/)).toBeVisible();
    expect(complete()).toBeEnabled();
  });
});

const WAITING_DETAIL = 'GET /services/s2';
const NOT_YET = /Todavía no salga\./;
const PAID_LATE = 'El cliente no pagó a tiempo';
const MINUTE = 60_000;

const waitingDetail = (
  status = 'AWAITING_PAYMENT',
  msLeft = 8 * MINUTE + 14_000,
): Reply => [
  200,
  {
    ...waitingItem,
    status,
    ...(status === 'PENDING' || status === 'QUOTED'
      ? { payment: undefined }
      : {
          payment: {
            id: 'p2',
            status: status === 'ACTIVE' ? 'CONFIRMED' : 'PENDING',
            amount: 95000,
            commission: 9500,
            operatorAmount: 85500,
            dueAt: new Date(Date.now() + msLeft).toISOString(),
          },
        }),
  },
];

const list = (...items: object[]): Reply => [200, { items, nextCursor: null }];
const paidItem = {
  ...waitingItem,
  status: 'ACTIVE',
  client: { name: 'Laura Gómez', phoneNumber: '+573015550198' },
  payment: { status: 'CONFIRMED', amount: 95000 },
};

const waiting = (routes: Record<string, Reply> = {}) =>
  fakeApi({
    'GET /api/me': [200, { operatorProfile: { available: true } }],
    [LIST]: list(waitingItem),
    [WAITING_DETAIL]: waitingDetail(),
    ...routes,
  });

const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
const asked = (calls: string[], call: string) =>
  calls.filter((c) => c === call).length;
const goTo = async (name: string) => {
  await fireEvent.press(screen.getByRole('tab', { name }));
  await wait(0);
};

async function openWaiting() {
  await render(
    <NavigationContainer>
      <OperatorTabs />
    </NavigationContainer>,
  );
  await goTo('Activo');
  await screen.findByText(NOT_YET);
}

describe('Activo por confirmar', () => {
  beforeEach(() => {
    featuresStore.setState({ features: ['serviciosOperador'] });
    jest.useFakeTimers({ now: new Date(2026, 11, 25, 15, 46) });
  });
  afterEach(() => {
    syncServerClock(new Date().toISOString());
    jest.useRealTimers();
  });

  it('dice que no salga, cuánto falta y los importes', async () => {
    waiting({
      'GET /api/me': [
        200,
        {
          operatorProfile: {
            available: true,
            lastLatitude: 10.424,
            lastLongitude: -75.526,
          },
        },
      ],
    });
    await openWaiting();

    expect(screen.getByText('Por confirmar')).toBeVisible();
    expect(screen.getByText('8:14')).toBeVisible();
    expect(screen.getByText('Vence a las 3:54 p. m.')).toBeVisible();
    expect(screen.getByText('Avería')).toBeVisible();
    expect(screen.getByText('Carro varado')).toBeVisible();
    expect(screen.getByText('10.424, -75.548 · a 2,4 km')).toBeVisible();
    expect(screen.getByText('Recibe del cliente')).toBeVisible();
    expect(screen.getByText('$85.500')).toBeVisible();
    expect(screen.getByText('$95.000')).toBeVisible();
    expect(screen.getByText('$9.500')).toBeVisible();
    expect(screen.queryByText('Cliente')).not.toBeOnTheScreen();
    expect(screen.queryByText('Marcar completado')).not.toBeOnTheScreen();

    await wait(1_000);
    expect(screen.getByText('8:13')).toBeVisible();
  });

  it('si no se sabe dónde está el operador, no muestra la distancia', async () => {
    waiting({ 'GET /api/me': 'offline' });
    await openWaiting();

    expect(screen.getByText('10.424, -75.548')).toBeVisible();
  });

  it('con poco tiempo dice que queda libre', async () => {
    waiting({ [WAITING_DETAIL]: waitingDetail('AWAITING_PAYMENT', 80_000) });
    await openWaiting();

    expect(screen.getByText('1:20')).toBeVisible();
    expect(
      screen.getByText('Si no paga a las 3:47 p. m., usted queda libre.'),
    ).toBeVisible();
  });

  it('con el reloj del teléfono adelantado usa la hora del servidor', async () => {
    const server = Date.now() - 7 * MINUTE;
    const [status, body] = waitingDetail('AWAITING_PAYMENT', MINUTE) as [
      number,
      object,
    ];
    waiting({
      [WAITING_DETAIL]: [
        status,
        body,
        { date: new Date(server).toUTCString() },
      ],
    });
    await openWaiting();

    expect(screen.getByText('8:00')).toBeVisible();
  });

  it('al llegar a cero espera lo que diga el servidor', async () => {
    waiting({ [WAITING_DETAIL]: waitingDetail('AWAITING_PAYMENT', 2_000) });
    await openWaiting();

    await wait(3_000);

    expect(screen.getByText('0:00')).toBeVisible();
    expect(
      screen.getByText('Se acabó el plazo. Estamos revisando el pago.'),
    ).toBeVisible();
    expect(screen.queryByText(PAID_LATE)).not.toBeOnTheScreen();
  });

  it('consulta cada 5 segundos solo con la pestaña a la vista', async () => {
    const { calls } = waiting();
    await openWaiting();
    await wait(0);
    const before = asked(calls, WAITING_DETAIL);

    await wait(10_000);
    expect(asked(calls, WAITING_DETAIL)).toBe(before + 2);
    expect(asked(calls, LIST)).toBe(1);

    await goTo('Cuenta');
    await wait(20_000);
    expect(asked(calls, WAITING_DETAIL)).toBe(before + 2);

    await goTo('Activo');
    expect(asked(calls, WAITING_DETAIL)).toBe(before + 3);
    expect(screen.getByText(NOT_YET)).toBeVisible();
  });

  it('al confirmarse el pago muestra al cliente y sigue consultando', async () => {
    waiting();
    await openWaiting();

    const { calls } = waiting({
      [LIST]: list(paidItem),
      [WAITING_DETAIL]: waitingDetail('ACTIVE'),
    });
    await wait(5_000);

    expect(screen.getByRole('alert')).toHaveTextContent(READY);
    expect(screen.getByText('Laura Gómez')).toBeVisible();
    expect(screen.getByText('301 555 0198')).toBeVisible();
    const lists = asked(calls, LIST);
    const details = asked(calls, WAITING_DETAIL);
    await wait(10_000);
    expect(asked(calls, WAITING_DETAIL)).toBe(details + 2);
    expect(asked(calls, LIST)).toBe(lists);
  });

  it('si se confirmó pero no cargan los datos, lo intenta otra vez', async () => {
    waiting();
    await openWaiting();
    waiting({ [LIST]: 'offline', [WAITING_DETAIL]: waitingDetail('ACTIVE') });
    await wait(5_000);
    expect(screen.getByText(/No pudimos actualizar\./)).toBeVisible();

    waiting({
      [LIST]: list(paidItem),
      [WAITING_DETAIL]: waitingDetail('ACTIVE'),
    });
    await wait(5_000);

    expect(screen.getByText('Laura Gómez')).toBeVisible();
  });

  it.each([
    ['vuelve a recibir cotizaciones', waitingDetail('PENDING')],
    ['tiene otras cotizaciones', waitingDetail('QUOTED')],
    ['ya es de otro operador', [404, { code: 'NOT_FOUND' }] as Reply],
  ])('si vence y la solicitud %s, lo dice', async (_case, reply) => {
    waiting();
    await openWaiting();

    const { calls } = waiting({ [WAITING_DETAIL]: reply });
    await wait(5_000);

    expect(screen.getByText(PAID_LATE)).toBeVisible();
    await wait(20_000);
    expect(asked(calls, WAITING_DETAIL)).toBe(1);

    await fireEvent.press(button('Ver servicios cercanos'));
    expect(screen.getByRole('tab', { name: 'Cercanos' })).toBeSelected();
  });

  it('si venció con la pestaña oculta, lo dice al volver', async () => {
    waiting();
    await openWaiting();
    await goTo('Cuenta');

    waiting({ [WAITING_DETAIL]: waitingDetail('PENDING') });
    await goTo('Activo');

    expect(screen.getByText(PAID_LATE)).toBeVisible();
  });

  it('si el cliente cancela, lo dice', async () => {
    waiting();
    await openWaiting();

    waiting({ [WAITING_DETAIL]: waitingDetail('CANCELLED') });
    await wait(5_000);

    expect(screen.getByText('El cliente canceló la solicitud')).toBeVisible();
  });

  it('si no se pudo actualizar, avisa, conserva los datos y se recupera', async () => {
    waiting();
    await openWaiting();

    waiting({ [WAITING_DETAIL]: 'offline' });
    await wait(5_000);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'No pudimos actualizar. Revise su internet. Lo intentamos otra vez en 5 segundos.',
    );
    expect(screen.getByText('Carro varado')).toBeVisible();

    waiting();
    await wait(5_000);
    expect(screen.getByText(NOT_YET)).toBeVisible();
  });
});

describe('Retirarse', () => {
  const WITHDRAW = 'POST /services/s2/withdraw';
  const ASK = '¿Retirarse de este servicio?';
  const LEFT = /Se retiró del servicio\. Ya puede cotizar otros\./;

  const press = async (name: string) => {
    await fireEvent.press(button(name));
    await wait(0);
  };
  async function confirm(routes: Record<string, Reply>) {
    waiting();
    await openWaiting();
    await press('Retirarme');
    const net = waiting(routes);
    await press('Sí, retirarme');
    return net;
  }

  beforeEach(() => {
    featuresStore.setState({ features: ['serviciosOperador'] });
    jest.useFakeTimers({ now: new Date(2026, 11, 25, 15, 46) });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('pide confirmación y se puede seguir esperando', async () => {
    const { calls } = waiting();
    await openWaiting();

    await press('Retirarme');
    expect(screen.getByText(ASK)).toBeVisible();
    await press('Seguir esperando');

    expect(screen.queryByText(ASK)).not.toBeOnTheScreen();
    expect(calls).not.toContain(WITHDRAW);
  });

  it('al retirarse abre Cercanos, lo dice y Activo queda libre', async () => {
    await confirm({ [WITHDRAW]: [200, { id: 's2', status: 'PENDING' }] });

    expect(screen.getByRole('tab', { name: 'Cercanos' })).toBeSelected();
    expect(screen.getByText(LEFT)).toBeVisible();

    await wait(5_000);
    expect(screen.queryByText(LEFT)).not.toBeOnTheScreen();

    waiting({ [LIST]: list() });
    await goTo('Activo');
    expect(screen.getByText('No tiene un servicio activo')).toBeVisible();
  });

  it('mientras se retira no se repite ni consulta', async () => {
    const { calls } = await confirm({ [WITHDRAW]: 'pending' });

    expect(button('Sí, retirarme')).toBeDisabled();
    await wait(10_000);

    expect(calls).toEqual([WITHDRAW]);
  });

  it('una consulta que salió antes del retiro no cambia la pantalla', async () => {
    let answer!: (reply: [number, unknown]) => void;
    const slow = new Promise<[number, unknown]>((resolve) => {
      answer = resolve;
    });
    waiting();
    await openWaiting();
    waiting({ [WAITING_DETAIL]: slow, [WITHDRAW]: 'pending' });
    await wait(5_000);
    await press('Retirarme');
    await press('Sí, retirarme');

    await act(async () =>
      answer(waitingDetail('PENDING') as [number, unknown]),
    );

    expect(screen.queryByText(PAID_LATE)).not.toBeOnTheScreen();
  });

  it('si ya pagaron, muestra el servicio activo', async () => {
    await confirm({
      [WITHDRAW]: [409, { code: 'CONFLICT' }],
      [LIST]: list(paidItem),
      [WAITING_DETAIL]: waitingDetail('ACTIVE'),
    });

    expect(screen.getByText('Laura Gómez')).toBeVisible();
    expect(screen.queryByText(ASK)).not.toBeOnTheScreen();
  });

  it('si se confirma con la pregunta abierta, la cierra', async () => {
    waiting();
    await openWaiting();
    await press('Retirarme');

    waiting({
      [LIST]: list(paidItem),
      [WAITING_DETAIL]: waitingDetail('ACTIVE'),
    });
    await wait(5_000);
    expect(screen.getByText('Laura Gómez')).toBeVisible();

    await goTo('Cuenta');
    waiting();
    await goTo('Activo');
    expect(screen.getByText(NOT_YET)).toBeVisible();
    expect(screen.queryByText(ASK)).not.toBeOnTheScreen();
  });

  it('si el plazo ya había vencido, lo dice', async () => {
    const gone: Reply = [404, { code: 'NOT_FOUND' }];
    await confirm({ [WITHDRAW]: gone, [WAITING_DETAIL]: gone });

    expect(screen.getByText(PAID_LATE)).toBeVisible();
  });

  it('sin conexión lo dice y deja intentar otra vez', async () => {
    await confirm({ [WITHDRAW]: 'offline' });

    expect(screen.getByText(/No pudimos confirmar su retiro\./)).toBeVisible();
    expect(button('Retirarme')).toBeEnabled();
  });

  it('si el retiro llegó pero la respuesta no, lo trata como retiro', async () => {
    await confirm({ [WITHDRAW]: 'offline' });

    waiting({ [WAITING_DETAIL]: waitingDetail('PENDING') });
    await wait(5_000);

    expect(screen.getByRole('tab', { name: 'Cercanos' })).toBeSelected();
    expect(screen.getByText(LEFT)).toBeVisible();
  });
});

const CANCELLED_AT = new Date(2026, 11, 25, 16, 30).toISOString();
const cancelledDetail = (
  cancelledBy: string | null,
  extra: object = {},
): Reply => {
  const [status, body] = waitingDetail('ACTIVE') as [number, object];
  return [
    status,
    {
      ...body,
      status: 'CANCELLED',
      cancelledAt: CANCELLED_AT,
      cancelledBy,
      noShowReport: null,
      ...extra,
    },
  ];
};
const CLIENT_LEFT = 'El cliente canceló: no siga el viaje';
const I_LEFT = 'Canceló el servicio';

const paid = (routes: Record<string, Reply> = {}) =>
  waiting({
    [LIST]: list(paidItem),
    [WAITING_DETAIL]: waitingDetail('ACTIVE'),
    ...routes,
  });

const press = async (name: string) => {
  await fireEvent.press(button(name));
  await wait(0);
};

async function openTab() {
  await render(
    <NavigationContainer>
      <OperatorTabs />
    </NavigationContainer>,
  );
  await goTo('Activo');
}

async function openPaid() {
  paid();
  await openTab();
  await screen.findByText('Laura Gómez');
}

const expectNoClientData = () => {
  for (const text of ['Laura Gómez', '301 555 0198', '10.4240, -75.5480']) {
    expect(screen.queryByText(text)).not.toBeOnTheScreen();
  }
};

const useClock = () => {
  beforeEach(() => {
    featuresStore.setState({ features: ['serviciosOperador'] });
    jest.useFakeTimers({ now: new Date(2026, 11, 25, 16, 45) });
  });
  afterEach(() => {
    jest.useRealTimers();
  });
};

describe('Activo pagado se actualiza (#250)', () => {
  useClock();

  it('consulta cada 5 segundos solo con la pestaña a la vista', async () => {
    await openPaid();
    const { calls } = paid();

    await wait(10_000);
    expect(calls).toEqual([WAITING_DETAIL, WAITING_DETAIL]);

    await goTo('Cuenta');
    const hidden = asked(calls, WAITING_DETAIL);
    await wait(20_000);
    expect(asked(calls, WAITING_DETAIL)).toBe(hidden);

    await goTo('Activo');
    expect(asked(calls, WAITING_DETAIL)).toBe(hidden + 1);
    expect(screen.getByText('Laura Gómez')).toBeVisible();
  });

  it('si el cliente cancela, dice que no siga y quita sus datos', async () => {
    await openPaid();

    const { calls } = paid({ [WAITING_DETAIL]: cancelledDetail('CLIENT') });
    await wait(5_000);

    expect(screen.getByText(CLIENT_LEFT)).toBeVisible();
    expect(
      screen.getByText(
        /El servicio de Avería .+ quedó cancelado\. Ya no ve los datos del cliente\./,
      ),
    ).toBeVisible();
    expectNoClientData();
    await wait(20_000);
    expect(asked(calls, WAITING_DETAIL)).toBe(1);

    await press('Ver servicios cercanos');
    expect(screen.getByRole('tab', { name: 'Cercanos' })).toBeSelected();
  });

  it('dice la hora del servicio si es de hoy', async () => {
    await openPaid();
    paid({
      [WAITING_DETAIL]: cancelledDetail('CLIENT', {
        createdAt: new Date(2026, 11, 25, 15, 42).toISOString(),
      }),
    });
    await wait(5_000);

    expect(
      screen.getByText(/El servicio de Avería de hoy a las 3:42 p\. m\. quedó/),
    ).toBeVisible();
  });

  it('dice la fecha del servicio si es de otro día', async () => {
    await openPaid();
    paid({
      [WAITING_DETAIL]: cancelledDetail('CLIENT', {
        createdAt: new Date(2026, 11, 24, 23, 50).toISOString(),
      }),
    });
    await wait(5_000);

    expect(
      screen.getByText(/El servicio de Avería del 24-dic-2026 quedó/),
    ).toBeVisible();
  });

  it('si pagó y canceló entre dos consultas, lo trata como pagado', async () => {
    waiting();
    await openWaiting();

    waiting({ [WAITING_DETAIL]: cancelledDetail('CLIENT') });
    await wait(5_000);

    expect(screen.getByText(CLIENT_LEFT)).toBeVisible();
  });

  it('si no se pudo actualizar, avisa, conserva los datos y se recupera', async () => {
    await openPaid();

    paid({ [WAITING_DETAIL]: 'offline' });
    await wait(5_000);
    expect(screen.getByText(/No pudimos actualizar\./)).toBeVisible();
    expect(screen.getByText('Laura Gómez')).toBeVisible();

    paid();
    await wait(5_000);
    expect(screen.queryByText(/No pudimos actualizar\./)).toBeNull();
  });

  it('si se completó y la respuesta no llegó, lo confirma', async () => {
    await openPaid();
    paid({
      'PATCH /services/s2/status': 'offline',
      [WAITING_DETAIL]: waitingDetail('COMPLETED'),
    });

    await press('Marcar completado');
    await wait(5_000);

    expect(screen.getByText('Servicio completado')).toBeVisible();
  });
});

describe('Cancelar un servicio pagado (#250)', () => {
  useClock();
  const CANCEL = 'POST /services/s2/cancel';
  const ASK = '¿Cancelar el servicio?';

  async function confirm(routes: Record<string, Reply>) {
    await openPaid();
    await press(LEAVE);
    const net = paid(routes);
    await press('Sí, cancelar');
    return net;
  }

  it('dice que al cliente se le devuelve la reserva y deja seguir', async () => {
    await openPaid();
    const { calls } = paid();

    await press(LEAVE);
    expect(screen.getByText(ASK)).toBeVisible();
    expect(
      screen.getByText(
        'Al cliente le devolvemos la reserva completa y le avisamos para que pida otra grúa. Dejará de ver sus datos.',
      ),
    ).toBeVisible();
    await press('Seguir con el servicio');

    expect(screen.queryByText(ASK)).not.toBeOnTheScreen();
    expect(calls).not.toContain(CANCEL);
    expect(screen.getByText('Laura Gómez')).toBeVisible();
  });

  it('al cancelar envía la devolución completa y lo confirma', async () => {
    const { calls, bodies } = await confirm({ [CANCEL]: [200, {}] });

    expect(bodies[calls.indexOf(CANCEL)]).toEqual({ expectedRefund: 'FULL' });
    expect(screen.getByText(I_LEFT)).toBeVisible();
    expect(
      screen.getByText(
        'Al cliente le devolvemos la reserva. Ya no ve sus datos. Puede cotizar otros servicios.',
      ),
    ).toBeVisible();
    expectNoClientData();

    await press('Ver servicios cercanos');
    expect(screen.getByRole('tab', { name: 'Cercanos' })).toBeSelected();
    paid({
      [LIST]: list({ ...paidItem, status: 'CANCELLED' }),
      [WAITING_DETAIL]: cancelledDetail('OPERATOR'),
    });
    await goTo('Activo');
    expect(screen.getByText('No tiene un servicio activo')).toBeVisible();
  });

  it('mientras cancela no se repite, no deja completar ni consulta', async () => {
    const { calls } = await confirm({ [CANCEL]: 'pending' });

    expect(button('Cancelando…')).toBeDisabled();
    expect(button('Marcar completado')).toBeDisabled();
    await wait(10_000);

    expect(calls).toEqual([CANCEL]);
  });

  it('sin conexión avisa y deja intentar otra vez', async () => {
    await confirm({ [CANCEL]: 'offline' });

    expect(
      screen.getByText(/No pudimos confirmar la cancelación\./),
    ).toBeVisible();
    expect(button(LEAVE)).toBeEnabled();
    expect(screen.getByText('Laura Gómez')).toBeVisible();
  });

  it('si la cancelación llegó pero la respuesta no, lo muestra', async () => {
    await confirm({ [CANCEL]: 'offline' });

    paid({ [WAITING_DETAIL]: cancelledDetail('OPERATOR') });
    await wait(5_000);

    expect(screen.getByText(I_LEFT)).toBeVisible();
  });

  it('si el cliente canceló primero, lo dice', async () => {
    await confirm({
      [CANCEL]: [409, { code: 'INVALID_TRANSITION' }],
      [WAITING_DETAIL]: cancelledDetail('CLIENT'),
    });

    expect(screen.getByText(CLIENT_LEFT)).toBeVisible();
  });

  it('si el cliente cancela con la pregunta abierta, la cierra', async () => {
    await openPaid();
    await press(LEAVE);

    paid({ [WAITING_DETAIL]: cancelledDetail('CLIENT') });
    await wait(5_000);

    expect(screen.getByText(CLIENT_LEFT)).toBeVisible();
    expect(screen.queryByText(ASK)).not.toBeOnTheScreen();
  });
});

describe('Cancelación con la app cerrada (#250)', () => {
  useClock();
  const gone = (id: string, payment = 'CONFIRMED') => ({
    ...paidItem,
    id,
    status: 'CANCELLED',
    client: { name: null, phoneNumber: null },
    payment: { status: payment, amount: 95000 },
  });
  const openWith = async (
    id: string,
    reply: Reply,
    payment = 'CONFIRMED',
    others: object[] = [],
  ) => {
    const net = waiting({
      [LIST]: list(gone(id, payment), ...others),
      [`GET /services/${id}`]: reply,
    });
    await openTab();
    return net;
  };

  it('al abrir dice que el cliente canceló, hasta que lo cierre', async () => {
    const reply = cancelledDetail('CLIENT', { id: 'c1' });
    await openWith('c1', reply);
    expect(await screen.findByText(CLIENT_LEFT)).toBeVisible();

    await goTo('Cuenta');
    await goTo('Activo');
    expect(screen.getByText(CLIENT_LEFT)).toBeVisible();

    await press('Ver servicios cercanos');
    await goTo('Activo');
    expect(screen.getByText('No tiene un servicio activo')).toBeVisible();
  });

  it('también si la devolución ya se hizo', async () => {
    await openWith('c2', cancelledDetail('CLIENT', { id: 'c2' }), 'REFUNDED');

    expect(await screen.findByText(CLIENT_LEFT)).toBeVisible();
  });

  it.each([
    [
      'hace más de 24 horas',
      'c3',
      cancelledDetail('CLIENT', {
        id: 'c3',
        cancelledAt: new Date(2026, 11, 24, 16, 44).toISOString(),
      }),
    ],
    ['por él mismo', 'c4', cancelledDetail('OPERATOR', { id: 'c4' })],
  ])('si se canceló %s, no lo repite', async (_case, id, reply) => {
    await openWith(id, reply);

    expect(
      await screen.findByText('No tiene un servicio activo'),
    ).toBeVisible();
  });

  it('una solicitud cancelada sin pagar no se consulta', async () => {
    const { calls } = await openWith('c5', 'offline', 'FAILED');

    expect(
      await screen.findByText('No tiene un servicio activo'),
    ).toBeVisible();
    expect(calls).not.toContain('GET /services/c5');
  });

  it('un servicio por confirmar tiene prioridad', async () => {
    await openWith('c6', 'offline', 'CONFIRMED', [waitingItem]);

    expect(await screen.findByText(NOT_YET)).toBeVisible();
  });
});

describe('Reportado por no llegar (#250)', () => {
  useClock();
  const REPORTED = 'El cliente reportó que usted no llegó';
  const WRITE = 'Escribir a Destrabe';
  const reported = (arrivalMinutes: number | null = 25) =>
    cancelledDetail('CLIENT', {
      noShowReport: {
        createdAt: CANCELLED_AT,
        arrivalMinutes,
        reportableFrom: new Date(2026, 11, 25, 16, 38).toISOString(),
      },
    });

  beforeEach(() => {
    process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP = '+57 300 000 0000';
  });
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP;
  });

  async function openReported(reply = reported()) {
    await openPaid();
    paid({ [WAITING_DETAIL]: reply });
    await wait(5_000);
  }

  it('dice el motivo y quita los datos del cliente', async () => {
    await openReported();

    expect(screen.getByText(REPORTED)).toBeVisible();
    expect(
      screen.getByText(
        'El servicio quedó cancelado y al cliente le devolvemos la reserva. Ya no ve sus datos.',
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        'No llegó a tiempo: pasaron los 25 minutos que indicó más 15 de margen (desde las 4:38 p. m.).',
      ),
    ).toBeVisible();
    expectNoClientData();
  });

  it('si no había indicado minutos, dice cuántos se contaron', async () => {
    await openReported(reported(null));

    expect(
      screen.getByText(
        'No llegó a tiempo: pasaron 30 minutos, porque su cotización no indicaba cuántos, más 15 de margen (desde las 4:38 p. m.).',
      ),
    ).toBeVisible();
  });

  it('deja escribir a Destrabe por WhatsApp', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openReported();

    expect(screen.getByText(/¿Fue un error\?/)).toBeVisible();
    await press(WRITE);

    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL.mock.calls[0]![0]).toMatch(
      /^https:\/\/wa\.me\/573000000000\?text=.*s2/,
    );
    openURL.mockRestore();
  });

  it('si WhatsApp no abre, muestra el número (#249)', async () => {
    const openURL = jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValue(new Error('sin app'));
    await openReported();

    await press(WRITE);

    expect(
      await screen.findByText(
        'No pudimos abrir WhatsApp. Escriba al +573000000000.',
      ),
    ).toBeVisible();
    openURL.mockRestore();
  });

  it('sin número configurado no ofrece escribir', async () => {
    delete process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP;
    await openReported();

    expect(screen.getByText(REPORTED)).toBeVisible();
    expect(screen.queryByRole('button', { name: WRITE })).toBeNull();
    expect(screen.queryByText(/¿Fue un error\?/)).toBeNull();
  });

  it('lleva a los servicios cercanos y no lo repite', async () => {
    await openReported();

    await press('Ver servicios cercanos');
    expect(screen.getByRole('tab', { name: 'Cercanos' })).toBeSelected();

    paid({
      [LIST]: list({ ...paidItem, status: 'CANCELLED' }),
      [WAITING_DETAIL]: reported(),
    });
    await goTo('Activo');
    expect(screen.getByText('No tiene un servicio activo')).toBeVisible();
  });
});
