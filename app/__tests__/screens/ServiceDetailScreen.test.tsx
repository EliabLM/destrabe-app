import React from 'react';
import { Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  act,
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import { ClientStack } from '../../src/navigation/ClientStack';
import { authStore } from '../../src/stores/authStore';
import { pendingPhotosStore } from '../../src/stores/pendingPhotosStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

const PHOTOS = { available: true, maxPerService: 3, maxBytes: 5 * 1024 * 1024 };
const SERVICE = 'GET /services/s1';
const QUOTES = 'GET /services/s1/quotes';

const service = (extra: object = {}) => ({
  id: 's1',
  type: 'BREAKDOWN',
  status: 'PENDING',
  originLat: 10.4236,
  originLng: -75.5478,
  description: 'El carro no prende.',
  createdAt: new Date(2026, 8, 30, 8, 0).toISOString(),
  acceptedQuoteId: null,
  payment: null,
  ...extra,
});

const detail = (
  svc: Reply = [200, service()],
  quotes: Reply = [200, []],
  extra: Record<string, Reply> = {},
) =>
  fakeApi({
    [SERVICE]: svc,
    [QUOTES]: quotes,
    'GET /api/photos': [200, PHOTOS],
    'GET /services/s1/cancellation': 'pending',
    'GET /services/s1/no-show': 'pending',
    ...extra,
  });

const quote = (id: string, amount: number, extra: object = {}) => ({
  id,
  amount,
  commission: amount / 10,
  operatorAmount: amount - amount / 10,
  estimatedMinutes: 25,
  note: null,
  operator: { truckType: 'Grúa de plataforma', rating: 0 },
  ...extra,
});

const quoted = (extra: Record<string, Reply> = {}) =>
  detail(
    [200, service({ status: 'QUOTED' })],
    [
      200,
      [
        quote('q1', 95000, { note: 'Llego por la avenida.' }),
        quote('q2', 120000, {
          operator: { truckType: 'Grúa de gancho', rating: 0 },
        }),
      ],
    ],
    extra,
  );

const open = () =>
  render(
    <NavigationContainer
      initialState={{
        routes: [
          { name: 'ServicesList' },
          { name: 'ServiceDetail', params: { serviceId: 's1' } },
        ],
      }}
    >
      <ClientStack />
    </NavigationContainer>,
  );

const button = (name: string) => screen.getByRole('button', { name });
const wait = (ms = 5_000) => act(() => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  pendingPhotosStore.setState({ byService: {}, uploaded: 0 });
  authStore.setState({
    token: 'token-1',
    user: { id: 'u1', phone: '+573001112233', role: UserRole.CLIENT },
    hydrated: true,
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('Detalle · carga', () => {
  it('mientras carga muestra el esqueleto', async () => {
    detail('pending', 'pending');

    await open();

    expect(
      screen.getAllByRole('progressbar', { name: 'Cargando' }).length,
    ).toBeGreaterThan(0);
  });

  it('si no existe o no es suyo, lo dice y deja volver', async () => {
    const missing: Reply = [404, { code: 'NOT_FOUND' }];
    detail(missing, missing, {
      'GET /services': [200, { items: [], nextCursor: null }],
    });
    await open();

    expect(
      await screen.findByText('No encontramos este servicio'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Puede que ya no exista o que no sea suyo.'),
    ).toBeOnTheScreen();
    await userEvent.press(button('Volver a mis servicios'));

    expect(await screen.findByText('Aún no tiene servicios')).toBeOnTheScreen();
  });

  it('sin conexión lo avisa y se recupera sola', async () => {
    jest.useFakeTimers();
    detail('offline', 'offline');
    await open();
    expect(await screen.findByText('Sin conexión')).toBeOnTheScreen();
    expect(button('Reintentar')).toBeOnTheScreen();
    expect(
      screen.queryByText('No encontramos este servicio'),
    ).not.toBeOnTheScreen();

    detail();
    await wait();

    expect(await screen.findByText('El carro no prende.')).toBeOnTheScreen();
    expect(screen.queryByText('Sin conexión')).not.toBeOnTheScreen();
  });

  it('si el servidor falla, dice qué pasó y deja reintentar', async () => {
    detail([500, {}], [500, {}]);
    await open();
    expect(
      await screen.findByText('No pudimos cargar el servicio'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('El servidor no respondió. Inténtelo más tarde.'),
    ).toBeOnTheScreen();
    detail();

    await userEvent.press(button('Reintentar'));

    expect(await screen.findByText('El carro no prende.')).toBeOnTheScreen();
  });
});

describe('Detalle · solicitud abierta', () => {
  it('muestra el servicio completo en español', async () => {
    const description = 'El carro no prende, parece la batería. '.repeat(5);
    detail([200, service({ type: 'TRANSFER', description })]);

    await open();

    const text = await screen.findByText(description.trim(), { exact: false });
    expect(text.props.numberOfLines).toBeUndefined();
    expect(screen.getByText('Traslado')).toBeOnTheScreen();
    expect(screen.getByText('Pendiente')).toBeOnTheScreen();
    expect(screen.getByText('10.4236, -75.5478')).toBeOnTheScreen();
    expect(screen.getByText('30-sept-2026')).toBeOnTheScreen();
  });

  it('sin cotizaciones dice que está esperando y se actualiza sola', async () => {
    jest.useFakeTimers();
    detail();
    await open();
    expect(await screen.findByText('Esperando cotizaciones')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Los operadores cercanos ya ven su solicitud. Esta pantalla se actualiza sola.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Si no acepta una cotización en 15 minutos, la solicitud se cancela.',
      ),
    ).toBeOnTheScreen();

    quoted();
    await wait();

    expect(await screen.findByText('2 cotizaciones')).toBeOnTheScreen();
    expect(screen.queryByText('Esperando cotizaciones')).not.toBeOnTheScreen();
  });

  it('muestra cada cotización con vehículo, reserva y pago al operador', async () => {
    quoted();

    await open();

    expect(await screen.findByText('$95.000')).toBeOnTheScreen();
    expect(screen.getByText('$120.000')).toBeOnTheScreen();
    expect(screen.getByText('Grúa de plataforma')).toBeOnTheScreen();
    expect(screen.getByText('Grúa de gancho')).toBeOnTheScreen();
    expect(screen.getByText('Llego por la avenida.')).toBeOnTheScreen();
    expect(screen.getByText('Cotizado')).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: 'Aceptar' })).toHaveLength(2);
    expect(screen.getAllByText('Reserva')).toHaveLength(2);
    expect(screen.getAllByText('Le paga al operador')).toHaveLength(2);
    for (const value of ['$9.500', '$85.500', '$12.000', '$108.000']) {
      expect(screen.getByText(value)).toBeOnTheScreen();
    }
    expect(
      screen.getByText(/la recibe Destrabe y la paga por la app/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/comisión|⭐/i)).not.toBeOnTheScreen();
  });
});

describe('Detalle · aceptar', () => {
  const ACCEPT = 'POST /quotes/q1/accept';
  const TITLE = '¿Aceptar la cotización de $95.000?';
  const CONFIRM = 'Aceptar y pagar la reserva';
  const ask = async () => {
    await screen.findByText('$95.000');
    await userEvent.press(
      screen.getAllByRole('button', { name: 'Aceptar' })[0]!,
    );
  };
  const accept = async () => {
    await ask();
    await userEvent.press(button(CONFIRM));
  };

  it('una cotización anterior sin tiempo de llegada se puede aceptar (#244)', async () => {
    detail(
      [200, service({ status: 'QUOTED' })],
      [200, [quote('q1', 95000, { estimatedMinutes: null })]],
    );
    await open();

    expect(
      await screen.findByRole('button', { name: 'Aceptar' }),
    ).toBeEnabled();
    expect(screen.queryByText(/~/)).not.toBeOnTheScreen();
  });

  it('antes de aceptar muestra el desglose y «Volver» no envía nada', async () => {
    const { calls } = quoted();
    await open();

    await ask();

    expect(screen.getByText(TITLE)).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Paga $9.500 de reserva por la app. La recibe Destrabe y hace parte del precio, no es un recargo.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Al operador le paga $85.500 directo.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Tiene 10 minutos para pagar la reserva. Mientras tanto, el operador espera.',
      ),
    ).toBeOnTheScreen();
    await userEvent.press(button('Volver'));

    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    expect(calls).not.toContain(ACCEPT);
  });

  it('mientras procesa no deja aceptar otra', async () => {
    const { calls, bodies } = quoted({ [ACCEPT]: 'pending' });
    await open();

    await accept();

    expect(button('Aceptando…')).toBeBusy();
    expect(button('Aceptar')).toBeDisabled();
    await userEvent.press(button('Aceptar'));
    expect(calls.filter((c) => c.startsWith('POST'))).toEqual([ACCEPT]);
    expect(bodies[calls.indexOf(ACCEPT)]).toEqual({ expectedAmount: 95000 });
  });

  it('al aceptar abre Pago', async () => {
    detail([200, service({ status: 'QUOTED' })], [200, [quote('q1', 95000)]], {
      [ACCEPT]: [200, {}],
    });
    await open();
    await screen.findByText('$95.000');
    detail(
      [
        200,
        service({
          status: 'AWAITING_PAYMENT',
          acceptedQuoteId: 'q1',
          payment: {
            id: 'p1',
            status: 'PENDING',
            amount: 95000,
            commission: 9500,
            operatorAmount: 85500,
            dueAt: new Date(Date.now() + 540_000).toISOString(),
          },
        }),
      ],
      [200, [quote('q1', 95000)]],
      { [ACCEPT]: [200, {}] },
    );

    await accept();

    expect(await screen.findByText('Pagar reserva $9.500')).toBeOnTheScreen();
  });

  it('si al aceptar se pierde la red, Pago deja reintentar', async () => {
    quoted();
    await open();
    await screen.findByText('$95.000');
    detail('offline', 'offline', { [ACCEPT]: [200, {}] });

    await accept();

    expect(await screen.findByText('Sin conexión')).toBeOnTheScreen();
    expect(button('Reintentar')).toBeOnTheScreen();
  });

  it('si el precio cambió, muestra el nuevo antes de decidir', async () => {
    quoted({ [ACCEPT]: [409, { code: 'QUOTE_CHANGED', amount: 105000 }] });
    await open();

    await accept();

    expect(
      await screen.findByText('El operador cambió el precio'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'La cotización ahora es de $105.000. Revísela y vuelva a decidir.',
      ),
    ).toBeOnTheScreen();
    await userEvent.press(button('Ver cotizaciones'));
    expect(
      screen.queryByText('El operador cambió el precio'),
    ).not.toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: 'Aceptar' })).toHaveLength(2);
  });

  it.each([
    [409, 'ALREADY_ACCEPTED'],
    [409, 'SERVICE_EXPIRED'],
    [409, 'INVALID_TRANSITION'],
    [404, 'NOT_FOUND'],
  ])('si ya no está disponible (%i %s), lo dice', async (status, code) => {
    const { calls } = quoted({ [ACCEPT]: [status, { code }] });
    await open();

    await accept();

    expect(await screen.findByText('Ya no disponible')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Este servicio ya no acepta cotizaciones. Puede que haya vencido o que ya aceptó otra.',
      ),
    ).toBeOnTheScreen();
    await userEvent.press(button('Entendido'));
    expect(screen.queryByText('Ya no disponible')).not.toBeOnTheScreen();
    expect(calls.slice(calls.indexOf(ACCEPT))).toContain(SERVICE);
  });

  it('con otro fallo lo avisa en la pantalla y deja reintentar', async () => {
    quoted({ [ACCEPT]: [500, {}] });
    await open();

    await accept();

    expect(
      await screen.findByText(
        'El servidor no respondió. Inténtelo más tarde.',
        {
          exact: false,
        },
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: 'Aceptar' })[0]).toBeEnabled();
  });
});

describe('Detalle · después de aceptar', () => {
  const QUOTE_LIST: Reply = [
    200,
    [
      quote('q1', 95000),
      quote('q2', 120000, {
        operator: { truckType: 'Grúa de gancho', rating: 0 },
      }),
    ],
  ];
  const accepted = (status: string, payment: string) =>
    detail(
      [
        200,
        service({
          status,
          acceptedQuoteId: 'q1',
          payment: {
            id: 'p1',
            status: payment,
            amount: 95000,
            commission: 9500,
            operatorAmount: 85500,
            dueAt: new Date(Date.now() + 540_000).toISOString(),
          },
        }),
      ],
      QUOTE_LIST,
    );

  const expectAcceptedQuote = async () => {
    expect(await screen.findByText('Cotización aceptada')).toBeOnTheScreen();
    expect(screen.getByText('Grúa de plataforma')).toBeOnTheScreen();
    expect(screen.queryByText('Grúa de gancho')).not.toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: 'Aceptar' }),
    ).not.toBeOnTheScreen();
    expect(screen.queryByText(/comisión/i)).not.toBeOnTheScreen();
  };

  it('por confirmar: lo dice y lleva a pagar la reserva', async () => {
    accepted('AWAITING_PAYMENT', 'PENDING');
    await open();

    await expectAcceptedQuote();
    expect(screen.getByText('Por confirmar')).toBeOnTheScreen();
    expect(
      screen.getByText('El servicio se confirma cuando pague la reserva.', {
        exact: false,
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Falta pagar la reserva.', { exact: false }),
    ).toBeTruthy();
    await userEvent.press(button('Ir a pagar $9.500'));

    expect(await screen.findByText('Pagar reserva $9.500')).toBeOnTheScreen();
  });

  const paid = (operator: object = {}) =>
    detail(
      [
        200,
        service({
          status: 'ACTIVE',
          acceptedQuoteId: 'q1',
          operator: {
            name: 'Jorge Restrepo',
            truckType: 'Grúa de plataforma',
            phoneNumber: '+573005550142',
            licensePlate: 'TKM482',
            ...operator,
          },
          payment: {
            id: 'p1',
            status: 'CONFIRMED',
            amount: 95000,
            commission: 9500,
            operatorAmount: 85500,
          },
        }),
      ],
      QUOTE_LIST,
    );

  it('pagado: muestra los datos del operador y cuánto le paga', async () => {
    paid();
    await open();

    expect(await screen.findByText('Jorge Restrepo')).toBeOnTheScreen();
    for (const value of [
      'Varada · 30-sept-2026',
      'Activo',
      'Grúa de plataforma · Placa TKM482',
      '300 555 0142 · Llega en ~25 min',
      'Le paga al operador $85.500, directo. La reserva de $9.500 ya está pagada.',
    ]) {
      expect(screen.getByText(value)).toBeOnTheScreen();
    }
    expect(screen.queryByText(/Ir a pagar|comisión/i)).toBeNull();
  });

  it('pagado: lo puede llamar', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    paid();
    await open();
    await screen.findByText('Jorge Restrepo');

    await userEvent.press(button('Llamar a Jorge'));

    expect(openURL).toHaveBeenCalledWith('tel:+573005550142');
  });

  it('si el teléfono no se abre, lo dice', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('sin app'));
    paid();
    await open();
    await screen.findByText('Jorge Restrepo');

    await userEvent.press(button('Llamar a Jorge'));

    expect(
      await screen.findByText(/No pudimos abrir el teléfono/),
    ).toBeOnTheScreen();
  });

  it.each([null, '+573005550142', '573005550142'])(
    'con el nombre %s dice «Operador de grúa»',
    async (name) => {
      paid({ name });
      await open();

      expect(await screen.findByText('Operador de grúa')).toBeOnTheScreen();
      expect(button('Llamar al operador')).toBeOnTheScreen();
    },
  );

  it('sigue el servicio hasta que se completa', async () => {
    jest.useFakeTimers();
    accepted('ACTIVE', 'CONFIRMED');
    await open();
    await screen.findByText('Activo');

    accepted('COMPLETED', 'CONFIRMED');
    await wait();

    expect(await screen.findByText('Completado')).toBeOnTheScreen();
    expect(screen.getByText('Servicio completado.')).toBeOnTheScreen();
    await expectAcceptedQuote();
  });

  it('con el pago rechazado lo dice y deja ver el pago', async () => {
    accepted('AWAITING_PAYMENT', 'FAILED');
    await open();

    await expectAcceptedQuote();
    expect(screen.getByText('El pago fue rechazado.')).toBeOnTheScreen();
    await userEvent.press(button('Ver el pago'));

    expect(await screen.findByText(/Wompi rechazó el pago/)).toBeOnTheScreen();
  });

  it('cancelado sin cotizaciones lo dice, sin botones', async () => {
    detail([200, service({ status: 'CANCELLED' })]);
    await open();

    expect(
      await screen.findByText(
        'Este servicio fue cancelado y no recibió cotizaciones.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Cancelado')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });

  it('cancelado con cotizaciones no deja aceptarlas', async () => {
    detail([200, service({ status: 'CANCELLED' })], QUOTE_LIST);
    await open();

    expect(
      await screen.findByText('Este servicio fue cancelado.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('$120.000')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });
});

describe('Detalle · la solicitud volvió a abrirse', () => {
  const reopened = (extra: object = {}, status = 'QUOTED') =>
    detail(
      [
        200,
        service({
          status,
          payment: {
            id: 'p1',
            status: 'FAILED',
            amount: 95000,
            commission: 9500,
            operatorAmount: 85500,
          },
          refund: null,
          ...extra,
        }),
      ],
      [200, [quote('q2', 120000)]],
    );
  const REOPENED = /Su solicitud volvió a recibir cotizaciones\./;

  it('lo dice y deja aceptar otra', async () => {
    reopened();
    await open();

    expect(await screen.findByText(REOPENED)).toBeOnTheScreen();
    expect(button('Aceptar')).toBeEnabled();
  });

  it('un pago tardío se avisa con su valor', async () => {
    reopened({ refund: { amount: 9500, late: true } });
    await open();

    expect(
      await screen.findByText(
        'Su pago de $9.500 llegó después del plazo. No se usó para este servicio: lo marcamos para devolución. Su solicitud sigue recibiendo cotizaciones.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(REOPENED)).not.toBeOnTheScreen();
  });

  it('otro cobro por devolver no dice que llegó tarde', async () => {
    reopened({ refund: { amount: 9500, late: false } }, 'CANCELLED');
    await open();

    expect(
      await screen.findByText(
        'Recibimos $9.500 que no se usaron para este servicio. Los marcamos para devolución.',
      ),
    ).toBeOnTheScreen();
  });
});

describe('Detalle · cancelar la solicitud', () => {
  const CANCEL = 'PATCH /services/s1/status';
  const TITLE = '¿Cancelar la solicitud?';
  const CONFIRM = 'Sí, cancelar la solicitud';
  const ask = async () => {
    await userEvent.press(
      await screen.findByRole('button', { name: 'Cancelar solicitud' }),
    );
  };

  it.each(['PENDING', 'QUOTED', 'AWAITING_PAYMENT'])(
    'se ofrece en %s',
    async (status) => {
      detail([200, service({ status })]);

      await open();

      expect(
        await screen.findByRole('button', { name: 'Cancelar solicitud' }),
      ).toBeOnTheScreen();
    },
  );

  it.each(['ACTIVE', 'COMPLETED', 'CANCELLED'])(
    'no se ofrece en %s',
    async (status) => {
      detail([200, service({ status })]);

      await open();
      await screen.findByText('El carro no prende.');

      expect(
        screen.queryByRole('button', { name: 'Cancelar solicitud' }),
      ).not.toBeOnTheScreen();
    },
  );

  it('pide confirmar y «Seguir esperando» no envía nada', async () => {
    const { calls } = detail();
    await open();

    await ask();

    expect(screen.getByText(TITLE)).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Los operadores dejarán de verla y no podrá recuperarla.',
      ),
    ).toBeOnTheScreen();
    await userEvent.press(button('Seguir esperando'));
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    expect(calls).not.toContain(CANCEL);
  });

  it('al confirmar cancela y lo muestra', async () => {
    detail();
    await open();
    await ask();
    const { calls, bodies } = detail(
      [200, service({ status: 'CANCELLED' })],
      [200, []],
      { [CANCEL]: [200, {}] },
    );

    await userEvent.press(button(CONFIRM));

    expect(await screen.findByText('Cancelado')).toBeOnTheScreen();
    expect(screen.getByText('Solicitud cancelada.')).toBeOnTheScreen();
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    expect(bodies[calls.indexOf(CANCEL)]).toEqual({ status: 'CANCELLED' });
  });

  it('por confirmar cancela sin costo antes de pagar', async () => {
    detail([
      200,
      service({
        status: 'AWAITING_PAYMENT',
        acceptedQuoteId: 'q1',
        payment: {
          id: 'p1',
          status: 'PENDING',
          amount: 95000,
          commission: 9500,
        },
      }),
    ]);
    await open();
    await ask();
    const { calls, bodies } = detail(
      [200, service({ status: 'CANCELLED' })],
      [200, []],
      { [CANCEL]: [200, {}] },
    );

    await userEvent.press(button(CONFIRM));

    expect(await screen.findByText('Cancelado')).toBeOnTheScreen();
    expect(bodies[calls.indexOf(CANCEL)]).toEqual({ status: 'CANCELLED' });
    expect(screen.queryByText(/Ir a pagar/)).not.toBeOnTheScreen();
  });

  it('mientras cancela no deja repetir', async () => {
    const { calls } = quoted({ [CANCEL]: 'pending' });
    await open();
    await ask();

    await userEvent.press(button(CONFIRM));
    await userEvent.press(button(CONFIRM));

    expect(button(CONFIRM)).toBeBusy();
    expect(calls.filter((c) => c === CANCEL)).toHaveLength(1);
  });

  it('mientras acepta una cotización no se puede cancelar', async () => {
    quoted({ 'POST /quotes/q1/accept': 'pending' });
    await open();
    await screen.findByText('$95.000');

    await userEvent.press(
      screen.getAllByRole('button', { name: 'Aceptar' })[0]!,
    );
    await userEvent.press(button('Aceptar y pagar la reserva'));

    expect(button('Cancelar solicitud')).toBeDisabled();
  });

  it('si no se puede, dice por qué y se actualiza', async () => {
    const { calls } = detail(undefined, undefined, {
      [CANCEL]: [409, { code: 'INVALID_TRANSITION' }],
    });
    await open();
    await ask();

    await userEvent.press(button(CONFIRM));

    expect(
      await screen.findByText(
        'Esta acción ya no está disponible para el servicio.',
        { exact: false },
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    expect(screen.queryByText('Solicitud cancelada.')).not.toBeOnTheScreen();
    expect(calls.slice(calls.indexOf(CANCEL))).toContain(SERVICE);
  });

  it('si el servicio deja de estar abierto, la confirmación se cierra', async () => {
    jest.useFakeTimers();
    detail();
    await open();
    await screen.findByText('Esperando cotizaciones');
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(button('Cancelar solicitud'));

    detail([200, service({ status: 'CANCELLED' })]);
    await wait();

    expect(await screen.findByText('Cancelado')).toBeOnTheScreen();
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
  });
});

describe('Detalle · fotos', () => {
  const FIXED =
    'Quedan fijas mientras el servicio sigue. Si vuelve a recibir cotizaciones, podrá cambiarlas.';
  const NOTICE =
    'La verán los operadores cercanos. Evite que salgan personas o la placa.';
  const photos = (...ids: string[]) => ids.map((id) => ({ id }));
  const UPLOAD = 'POST /services/s1/photos';

  beforeEach(() => {
    global.fetch = jest.fn(async (uri: string) => ({
      blob: async () => ({ from: uri }),
    })) as never;
    jest
      .mocked(ImagePicker.requestCameraPermissionsAsync)
      .mockResolvedValue({ granted: true } as never);
  });

  it('con la solicitud abierta muestra las fotos, el contador y cómo agregar o quitar', async () => {
    detail([200, service({ photos: photos('p1', 'p2') })]);

    await open();

    expect(await screen.findByText('Fotos')).toBeOnTheScreen();
    expect(screen.getByText('2 de 3')).toBeOnTheScreen();
    expect(screen.getByLabelText('Foto 1')).toBeOnTheScreen();
    expect(screen.getByLabelText('Foto 2')).toBeOnTheScreen();
    expect(button('Quitar foto 1')).toBeOnTheScreen();
    expect(button('Quitar foto 2')).toBeOnTheScreen();
    expect(button('Tomar foto')).toBeOnTheScreen();
    expect(button('Galería')).toBeOnTheScreen();
    expect(screen.getByText(NOTICE)).toBeOnTheScreen();
  });

  it('sin fotos todavía deja agregar mientras recibe cotizaciones', async () => {
    detail();

    await open();

    expect(await screen.findByText('0 de 3')).toBeOnTheScreen();
    expect(button('Tomar foto')).toBeOnTheScreen();
  });

  it('si el servidor no tiene fotos, no muestra la tarjeta', async () => {
    detail([200, service()], [200, []], {
      'GET /api/photos': [200, { ...PHOTOS, available: false }],
    });

    await open();
    await screen.findByText('El carro no prende.');

    expect(screen.queryByText('Fotos')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tomar foto' })).toBeNull();
  });

  it('con 3 fotos no ofrece agregar más', async () => {
    detail([200, service({ photos: photos('p1', 'p2', 'p3') })]);

    await open();

    expect(await screen.findByText('3 de 3')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Galería' })).toBeNull();
  });

  it('quita una foto después de confirmar', async () => {
    const { calls } = detail(
      [200, service({ photos: photos('p1', 'p2') })],
      [200, []],
      {
        'DELETE /services/s1/photos/p1': [204],
      },
    );
    await open();
    await screen.findByText('2 de 3');

    await userEvent.press(button('Quitar foto 1'));

    expect(await screen.findByText('¿Quitar esta foto?')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Los operadores ya no la verán. Puede agregar otra mientras reciba cotizaciones.',
      ),
    ).toBeOnTheScreen();
    expect(calls).not.toContain('DELETE /services/s1/photos/p1');
    detail([200, service({ photos: photos('p2') })], [200, []], {
      'DELETE /services/s1/photos/p1': [204],
    });
    await userEvent.press(button('Quitar foto'));

    expect(await screen.findByText('1 de 3')).toBeOnTheScreen();
    expect(screen.queryByText('¿Quitar esta foto?')).toBeNull();
  });

  it('«Volver» deja la foto donde estaba', async () => {
    const { calls } = detail([200, service({ photos: photos('p1') })]);
    await open();
    await screen.findByText('1 de 3');

    await userEvent.press(button('Quitar foto 1'));
    await userEvent.press(button('Volver'));

    expect(calls.some((c) => c.startsWith('DELETE'))).toBe(false);
    expect(screen.getByLabelText('Foto 1')).toBeOnTheScreen();
  });

  it('agrega una foto desde el detalle y la sube', async () => {
    const { calls, bodies } = detail([200, service()], [200, []], {
      [UPLOAD]: [201, { id: 'p1' }],
    });
    jest.mocked(ImagePicker.launchCameraAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///a.jpg', width: 800, height: 600 }],
    } as never);
    await open();
    await screen.findByText('0 de 3');

    await userEvent.press(button('Tomar foto'));

    await waitFor(() => expect(calls).toContain(UPLOAD));
    expect(bodies[calls.indexOf(UPLOAD)]).toEqual({
      from: 'reducida:file:///a.jpg',
    });
  });

  it('las fotos recién enviadas aparecen «Subiendo» con el aviso de solicitud enviada', async () => {
    detail([200, service()], [200, []], { [UPLOAD]: 'pending' });
    pendingPhotosStore.getState().enqueue('s1', ['file:///a.jpg']);

    await open();

    expect(await screen.findByText('Subiendo')).toBeOnTheScreen();
    expect(screen.getByText('1 de 3')).toBeOnTheScreen();
    expect(
      screen.getByText('Solicitud enviada. Subiendo 1 foto…'),
    ).toBeOnTheScreen();
  });

  it('si una foto falla, la solicitud sigue enviada y «Reintentar» sube solo esa', async () => {
    const { calls } = detail(
      [200, service({ photos: photos('p1') })],
      [200, []],
      {
        [UPLOAD]: [503, { code: 'PHOTO_STORAGE_UNAVAILABLE' }],
      },
    );
    pendingPhotosStore.getState().enqueue('s1', ['file:///b.jpg']);
    await open();

    expect(await screen.findByText('No se subió')).toBeOnTheScreen();
    expect(
      screen.getByText('1 foto no se subió. La solicitud ya está enviada.', {
        exact: false,
      }),
    ).toBeOnTheScreen();
    expect(screen.getByText('2 de 3')).toBeOnTheScreen();
    expect(calls.filter((c) => c === 'POST /services')).toHaveLength(0);

    detail([200, service({ photos: photos('p1', 'p2') })], [200, []], {
      [UPLOAD]: [201, { id: 'p2' }],
    });
    await userEvent.press(button('Reintentar'));

    await waitFor(() => expect(screen.queryByText('No se subió')).toBeNull());
    expect(await screen.findByText('2 de 3')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('con la reserva por pagar las fotos quedan fijas', async () => {
    detail([
      200,
      service({
        status: 'AWAITING_PAYMENT',
        photos: photos('p1', 'p2'),
        payment: {
          id: 'pay1',
          status: 'PENDING',
          amount: 95000,
          commission: 9500,
          operatorAmount: 85500,
        },
      }),
    ]);

    await open();

    expect(await screen.findByText(FIXED)).toBeOnTheScreen();
    expect(screen.getByLabelText('Foto 1')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Quitar foto/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tomar foto' })).toBeNull();
  });

  it('si el servidor las cerró (409), la pantalla se actualiza y las muestra fijas', async () => {
    detail([200, service({ photos: photos('p1') })], [200, []], {
      'DELETE /services/s1/photos/p1': [409, { code: 'PHOTOS_LOCKED' }],
    });
    await open();
    await screen.findByText('1 de 3');
    await userEvent.press(button('Quitar foto 1'));
    detail(
      [
        200,
        service({
          status: 'AWAITING_PAYMENT',
          photos: photos('p1'),
          payment: {
            id: 'pay1',
            status: 'PENDING',
            amount: 95000,
            commission: 9500,
            operatorAmount: 85500,
          },
        }),
      ],
      [200, []],
      { 'DELETE /services/s1/photos/p1': [409, { code: 'PHOTOS_LOCKED' }] },
    );

    await userEvent.press(button('Quitar foto'));

    expect(await screen.findByText(FIXED)).toBeOnTheScreen();
  });

  it('si falla la consulta de fotos, conserva la tarjeta y el «Reintentar» de lo pendiente', async () => {
    detail([200, service({ photos: photos('p1') })], [200, []], {
      'GET /api/photos': [500, {}],
      [UPLOAD]: [503, { code: 'PHOTO_STORAGE_UNAVAILABLE' }],
    });
    pendingPhotosStore.getState().enqueue('s1', ['file:///b.jpg']);

    await open();

    expect(await screen.findByText('No se subió')).toBeOnTheScreen();
    expect(screen.getByText('Fotos')).toBeOnTheScreen();
    expect(button('Reintentar')).toBeOnTheScreen();
    expect(screen.getByLabelText('Foto 1')).toBeOnTheScreen();
  });

  it.each([
    [409, 'PHOTO_LIMIT_REACHED', 'Ya tiene 3 fotos'],
    [413, 'PHOTO_TOO_LARGE', 'pesa demasiado'],
    [429, 'PHOTO_RATE_LIMITED', 'Espere un momento'],
    [503, 'PHOTO_STORAGE_UNAVAILABLE', 'no están disponibles'],
  ])(
    'si el servidor responde %s dice el motivo',
    async (status, code, reason) => {
      detail([200, service()], [200, []], {
        [UPLOAD]: [status, { code }],
      });
      pendingPhotosStore.getState().enqueue('s1', ['file:///b.jpg']);

      await open();

      expect(await screen.findByText('No se subió')).toBeOnTheScreen();
      expect(screen.getByText(reason, { exact: false })).toBeOnTheScreen();
    },
  );

  it('después de aceptar, una foto que no se subió se puede quitar y no ofrece reintentar', async () => {
    detail(
      [
        200,
        service({
          status: 'AWAITING_PAYMENT',
          payment: {
            id: 'pay1',
            status: 'PENDING',
            amount: 95000,
            commission: 9500,
            operatorAmount: 85500,
          },
        }),
      ],
      [200, []],
      { [UPLOAD]: [409, { code: 'PHOTOS_LOCKED' }] },
    );
    pendingPhotosStore.getState().enqueue('s1', ['file:///b.jpg']);

    await open();

    expect(await screen.findByText('No se subió')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    await userEvent.press(button('Quitar foto 1'));
    expect(screen.queryByText('No se subió')).toBeNull();
  });

  it('una solicitud sin fotos y ya cotizada no muestra la tarjeta de fotos', async () => {
    detail([
      200,
      service({
        status: 'AWAITING_PAYMENT',
        payment: {
          id: 'pay1',
          status: 'PENDING',
          amount: 95000,
          commission: 9500,
          operatorAmount: 85500,
        },
      }),
    ]);

    await open();
    await screen.findByText('El carro no prende.');

    expect(screen.queryByText('Fotos')).toBeNull();
  });
});

describe('Detalle · foto de la grúa (#296)', () => {
  const SOURCE = (id: string, version = 'v1') => ({
    uri: `http://localhost:3000/api/operators/${id}/photo?v=${version}`,
    headers: { Authorization: 'Bearer token-1' },
  });

  it('cada cotización con foto la muestra y la que no tiene se ve completa', async () => {
    detail(
      [200, service({ status: 'QUOTED' })],
      [
        200,
        [
          quote('q1', 95000, {
            operatorProfileId: 'op-1',
            operator: {
              truckType: 'Grúa de plataforma',
              rating: 0,
              hasPhoto: true,
              photoVersion: 'v1',
            },
          }),
          quote('q2', 120000, {
            operatorProfileId: 'op-2',
            operator: {
              truckType: 'Grúa de gancho',
              rating: 0,
              hasPhoto: false,
            },
          }),
        ],
      ],
    );

    await open();

    expect(await screen.findByText('$95.000')).toBeOnTheScreen();
    const photos = screen.getAllByTestId('operator-photo');
    expect(photos).toHaveLength(1);
    expect(photos[0]!.props.source).toEqual(SOURCE('op-1'));
    expect(screen.getByText('$120.000')).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: 'Aceptar' })).toHaveLength(2);
  });

  it('una foto que no carga deja un marcador y la cotización sigue completa', async () => {
    detail(
      [200, service({ status: 'QUOTED' })],
      [
        200,
        [
          quote('q1', 95000, {
            operatorProfileId: 'op-1',
            operator: {
              truckType: 'Grúa de plataforma',
              rating: 0,
              hasPhoto: true,
              photoVersion: 'v1',
            },
          }),
        ],
      ],
    );
    await open();
    await screen.findByText('$95.000');

    await act(async () => {
      screen.getByTestId('operator-photo').props.onError();
    });

    expect(screen.queryByTestId('operator-photo')).toBeNull();
    expect(screen.getByLabelText('Grúa sin foto')).toBeOnTheScreen();
    expect(button('Aceptar')).toBeEnabled();
  });

  it('el servicio activo muestra la foto grande de la grúa', async () => {
    detail(
      [
        200,
        service({
          status: 'ACTIVE',
          acceptedQuoteId: 'q1',
          operator: {
            id: 'op-1',
            hasPhoto: true,
            photoVersion: 'v1',
            name: 'Jorge Restrepo',
            truckType: 'Grúa de plataforma',
            phoneNumber: '+573005550142',
            licensePlate: 'TKM482',
          },
          payment: {
            id: 'p1',
            status: 'CONFIRMED',
            amount: 95000,
            commission: 9500,
            operatorAmount: 85500,
          },
        }),
      ],
      [200, [quote('q1', 95000)]],
    );

    await open();

    expect(await screen.findByText('Jorge Restrepo')).toBeOnTheScreen();
    expect(screen.getByTestId('operator-photo').props.source).toEqual(
      SOURCE('op-1'),
    );
  });

  it('sin foto, el servicio activo se ve igual que antes', async () => {
    detail(
      [
        200,
        service({
          status: 'ACTIVE',
          acceptedQuoteId: 'q1',
          operator: {
            id: 'op-1',
            hasPhoto: false,
            name: 'Jorge Restrepo',
            truckType: 'Grúa de plataforma',
            phoneNumber: '+573005550142',
            licensePlate: 'TKM482',
          },
          payment: {
            id: 'p1',
            status: 'CONFIRMED',
            amount: 95000,
            commission: 9500,
            operatorAmount: 85500,
          },
        }),
      ],
      [200, [quote('q1', 95000)]],
    );

    await open();

    expect(await screen.findByText('Jorge Restrepo')).toBeOnTheScreen();
    expect(screen.queryByTestId('operator-photo')).toBeNull();
  });
});
