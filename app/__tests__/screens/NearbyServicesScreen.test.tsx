import React from 'react';
import { Dimensions } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  within,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import * as Location from 'expo-location';
import { OperatorTabs } from '../../src/navigation/OperatorTabs';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

function gps(granted: boolean) {
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockResolvedValue({ granted } as never);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue({
    coords: { latitude: 10.4, longitude: -75.51 },
  } as never);
}

const service = (id: string, type: string, quoteCount: number) => ({
  id,
  type,
  status: quoteCount ? 'QUOTED' : 'PENDING',
  originLat: 10.411,
  originLng: -75.51,
  description: `Servicio ${id}`,
  createdAt: new Date(Date.now() - 2 * 60_000).toISOString(),
  quoteCount,
});
const LIST = [service('s1', 'BREAKDOWN', 0), service('s2', 'TRANSFER', 2)];

const ESTIMATE: Reply = [
  200,
  { amount: 95000, commission: 9500, operatorAmount: 85500 },
];
const NO_GPS =
  'No tenemos la ubicación del teléfono. Toque el mapa para marcar dónde está.';
const OFFLINE = 'Sin conexión. Revise su internet e inténtelo de nuevo.';
const MINIMUM = 'La cotización mínima es de $50.000.';
const POST = 'POST /services/s1/quotes';

const NEARBY = 'GET /services/nearby';
const CARRIED = ['CAR', 'PICKUP_SUV'];
const EDIT_HINT =
  'Solo recibe solicitudes de los tipos marcados. Las solicitudes viejas, sin tipo, le llegan igual.';
const LOAD_FAILED = 'No pudimos cargar los servicios';

function held() {
  let answer!: (list: unknown[]) => void;
  const reply = new Promise<[number, unknown]>((resolve) => {
    answer = (list) => resolve([200, list]);
  });
  return { reply, answer };
}

const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
const tapMap = (lng: number, lat: number) =>
  fireEvent(screen.getByTestId('mapbox-map'), 'press', {
    geometry: { type: 'Point', coordinates: [lng, lat] },
  });
const asked = (calls: string[]) => calls.filter((c) => c === NEARBY).length;

const api = (routes: Record<string, Reply> = {}) =>
  fakeApi({
    'GET /api/me': [200, { operatorProfile: { available: false } }],
    'GET /services/nearby': [200, LIST],
    'GET /quotes/estimate': ESTIMATE,
    ...routes,
  });

async function open() {
  await render(
    <NavigationContainer>
      <OperatorTabs />
    </NavigationContainer>,
  );
  await userEvent.press(screen.getByRole('tab', { name: 'Cercanos' }));
}

const button = (name: string) => screen.getByRole('button', { name });
const send = () => button('Enviar cotización');
const typeAmount = (text: string) =>
  fireEvent.changeText(screen.getByLabelText('Importe *'), text);
const typeMinutes = (text: string) =>
  fireEvent.changeText(
    screen.getByLabelText('Minutos estimados de llegada *'),
    text,
  );
const fillQuote = async () => {
  await typeAmount('95000');
  await typeMinutes('25');
};

async function openSheet() {
  await open();
  await screen.findByText('Servicio s1');
  await userEvent.press(screen.getAllByRole('button', { name: 'Cotizar' })[0]!);
  await userEvent.press(screen.getByRole('button', { name: 'Cotizar' }));
}

describe('Servicios cercanos', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.prueba';
    gps(true);
  });

  it('muestra tipo, distancia y número de cotizaciones', async () => {
    api();
    await open();

    expect(await screen.findByText('Avería')).toBeVisible();
    expect(screen.getByText('Traslado')).toBeVisible();
    expect(screen.getByText('A 1,2 km · Sin cotizaciones')).toBeVisible();
    expect(screen.getByText('A 1,2 km · 2 cotizaciones')).toBeVisible();
    expect(screen.getAllByText('Hace 2 min')).toHaveLength(2);
    expect(screen.getAllByText('Servicios cercanos')).toHaveLength(1);
  });

  it('sin ubicación avisa y pide elegir un punto', async () => {
    gps(false);
    const { calls } = api();
    await open();

    expect(await screen.findByText(NO_GPS)).toBeVisible();
    expect(screen.getByText('Elija un punto en el mapa')).toBeVisible();
    expect(calls).not.toContain('GET /services/nearby');

    await fireEvent(screen.getByTestId('mapbox-map'), 'press', {
      geometry: { type: 'Point', coordinates: [-75.51, 10.4] },
    });
    expect(await screen.findByText('Servicio s1')).toBeVisible();
  });

  it('mientras consulta muestra la carga', async () => {
    api({ 'GET /services/nearby': 'pending' });
    await open();

    expect(await screen.findAllByLabelText('Cargando')).not.toHaveLength(0);
  });

  it('sin servicios recuerda los vehículos que carga', async () => {
    api({
      'GET /api/me': [
        200,
        { operatorProfile: { available: false, vehicleTypes: CARRIED } },
      ],
      'GET /services/nearby': [200, []],
    });
    await open();

    expect(await screen.findByText('No hay solicitudes cerca')).toBeVisible();
    expect(
      await screen.findByText(
        'Le llegan las de: Automóvil y Camioneta o SUV, a 5 km o menos.',
      ),
    ).toBeVisible();

    await userEvent.press(button('Cambiar vehículos que carga'));

    expect(await screen.findByText(EDIT_HINT)).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Cuenta' })).toBeSelected();
  });

  it('si no carga, permite reintentar', async () => {
    api({ 'GET /services/nearby': 'offline' });
    await open();
    expect(await screen.findByText(OFFLINE)).toBeVisible();

    api();
    await userEvent.press(button('Reintentar'));

    expect(await screen.findByText('Servicio s1')).toBeVisible();
  });

  it('cambiar los vehículos desde Cercanos vuelve a Cuenta al guardar', async () => {
    api({
      'GET /api/me': [
        200,
        { operatorProfile: { available: false, vehicleTypes: CARRIED } },
      ],
      'GET /services/nearby': [200, []],
      'PATCH /api/operator/profile': [
        200,
        { vehicleTypes: ['CAR', 'PICKUP_SUV', 'VAN'] },
      ],
    });
    await open();
    await userEvent.press(
      await screen.findByText('Cambiar vehículos que carga'),
    );
    await screen.findByText(EDIT_HINT);

    await userEvent.press(
      await screen.findByRole('checkbox', { name: 'Van o microbús' }),
    );
    await userEvent.press(button('Guardar'));

    expect(
      await screen.findByText(
        'Listo. Recibirá solicitudes de 3 tipos de vehículo.',
      ),
    ).toBeVisible();
    expect(button('Cerrar sesión')).toBeVisible();
    expect(screen.queryByText(EDIT_HINT)).not.toBeOnTheScreen();
  });

  it('si falla una actualización, conserva la lista y avisa', async () => {
    jest.useFakeTimers();
    api();
    await open();
    await screen.findByText('Servicio s1');

    api({ 'GET /services/nearby': 'offline' });
    await act(() => jest.advanceTimersByTimeAsync(10_000));

    expect(screen.getByText(/Revise su internet/)).toBeVisible();
    expect(screen.getByText('Servicio s1')).toBeVisible();
    jest.useRealTimers();
  });
});

describe('Servicios cercanos con la red lenta', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.prueba';
    gps(true);
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('si las consultas vencen, avisa y ofrece reintentar', async () => {
    api({ [NEARBY]: 'timeout' });
    await open();

    await wait(16_000);

    expect(screen.getByText(LOAD_FAILED)).toBeVisible();
    expect(button('Reintentar')).toBeVisible();

    await wait(30_000);

    expect(screen.getByText(LOAD_FAILED)).toBeVisible();
  });

  it('si las actualizaciones vencen, conserva la lista y avisa', async () => {
    api();
    await open();
    await screen.findByText('Servicio s1');

    api({ [NEARBY]: 'timeout' });
    await wait(26_000);

    expect(screen.getByText('No se actualizó la lista.')).toBeVisible();
    expect(screen.getByText('Servicio s1')).toBeVisible();
  });

  it('no repite una consulta del mismo punto sin responder', async () => {
    const { calls } = api({ [NEARBY]: 'pending' });
    await open();
    await wait(0);

    await wait(10_000);
    await tapMap(-75.51, 10.4);
    await wait(0);

    expect(asked(calls)).toBe(1);
  });

  it('la respuesta del punto anterior no pisa la nueva', async () => {
    const first = held();
    api({ [NEARBY]: first.reply });
    await open();
    await wait(0);

    api({ [NEARBY]: [200, [service('s9', 'BREAKDOWN', 0)]] });
    await tapMap(-75.6, 10.5);
    await wait(0);
    await act(async () => first.answer(LIST));
    await wait(0);

    expect(screen.getByText('Servicio s9')).toBeVisible();
    expect(screen.queryByText('Servicio s1')).not.toBeOnTheScreen();
  });

  it('al cotizar con una consulta en curso, pide la lista al terminar', async () => {
    api({ [POST]: [201, {}] });
    await open();
    await screen.findByText('Servicio s1');

    const slow = held();
    const { calls } = api({ [NEARBY]: slow.reply, [POST]: [201, {}] });
    await wait(10_000);
    await fireEvent.press(
      screen.getAllByRole('button', { name: 'Cotizar' })[0]!,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Cotizar' }));
    await fillQuote();
    await wait(0);
    await fireEvent.press(send());
    await wait(0);

    expect(screen.getByText('Cotización enviada.')).toBeVisible();
    expect(asked(calls)).toBe(1);

    await act(async () => slow.answer(LIST));
    await wait(0);

    expect(asked(calls)).toBe(2);
  });
});

describe('Hoja de cotizar', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.prueba';
    gps(true);
  });

  it('se abre sobre la lista y muestra lo que recibe', async () => {
    const { calls } = api();
    await openSheet();
    expect(screen.getByText('Cotizar servicio')).toBeVisible();
    expect(screen.getByText('Servicio s1')).toBeOnTheScreen();
    expect(send()).toBeDisabled();

    await typeAmount('95.000');

    expect(await screen.findByText('$85.500')).toBeVisible();
    expect(screen.getByText('Recibe del cliente')).toBeVisible();
    expect(screen.getByText('Comisión')).toBeVisible();
    expect(screen.getByText('$9.500')).toBeVisible();
    expect(
      screen.getByText(
        'La comisión (10 %) la paga el cliente por la app. Lo demás se lo paga a usted directo.',
      ),
    ).toBeVisible();
    expect(calls.filter((c) => c === 'GET /quotes/estimate')).toHaveLength(1);
  });

  it('sin importe pide escribirlo', async () => {
    const { calls } = api();
    await openSheet();

    expect(
      screen.getByText('Escriba el importe para ver lo que recibe.'),
    ).toBeVisible();
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(calls).not.toContain('GET /quotes/estimate');
  });

  it('con menos del mínimo avisa, no calcula y no deja enviar', async () => {
    const { calls } = api();
    await openSheet();

    await typeAmount('49999');

    expect(screen.getByText(MINIMUM)).toBeVisible();
    expect(send()).toBeDisabled();
    expect(screen.queryByText('Recibe del cliente')).not.toBeOnTheScreen();
    expect(calls).not.toContain('GET /quotes/estimate');
  });

  it('la ayuda del importe dice el mínimo (#240)', async () => {
    api();
    await openSheet();

    expect(
      screen.getByText(
        'Pesos colombianos, sin centavos. Entre $50.000 y $2.000.000.',
      ),
    ).toBeVisible();
  });

  it('explica para qué se usa el tiempo de llegada (#244)', async () => {
    api();
    await openSheet();

    expect(
      screen.getByText(
        'Entre 5 y 120, desde que el cliente paga la reserva. Si no llega, el cliente podrá reportarlo 15 minutos después de ese tiempo.',
      ),
    ).toBeVisible();
  });

  it('sin el tiempo de llegada no deja enviar (#244)', async () => {
    api();
    await openSheet();

    await typeAmount('95000');
    expect(send()).toBeDisabled();

    await typeMinutes('25');
    expect(send()).toBeEnabled();
  });

  const minutes = () => screen.getByLabelText('Minutos estimados de llegada *');
  const MISSING =
    'Indique en cuánto llega. Con ese tiempo, más 15 minutos, el cliente puede reportar si no llegó.';

  it('sugiere un tiempo y no reclama antes de tocar el campo (#250)', async () => {
    api();
    await openSheet();
    await typeAmount('95000');

    expect(minutes()).toHaveProp('placeholder', 'Ej.: 25');
    expect(screen.queryByText(MISSING)).not.toBeOnTheScreen();
  });

  it('si deja vacío el tiempo de llegada, lo pide (#250)', async () => {
    api();
    await openSheet();
    await typeAmount('95000');

    await fireEvent(minutes(), 'blur');
    expect(screen.getByText(MISSING)).toBeVisible();
    expect(send()).toBeDisabled();

    await typeMinutes('25');
    expect(screen.queryByText(MISSING)).not.toBeOnTheScreen();
    expect(send()).toBeEnabled();
  });

  it.each([
    ['4', 'El tiempo mínimo es de 5 minutos.'],
    ['121', 'El tiempo máximo es de 120 minutos.'],
  ])('con %s minutos avisa y no deja enviar (#244)', async (text, message) => {
    api();
    await openSheet();
    await typeAmount('95000');

    await typeMinutes(text);

    expect(screen.getByText(message)).toBeVisible();
    expect(send()).toBeDisabled();
  });

  it('si no puede calcular lo que recibe, avisa y deja enviar', async () => {
    api({ 'GET /quotes/estimate': 'offline' });
    await openSheet();

    await fillQuote();

    expect(
      await screen.findByText(/No pudimos calcular cuánto recibe\./),
    ).toBeVisible();
    expect(send()).toBeEnabled();
  });

  it('enviando no se puede repetir ni cerrar', async () => {
    api({ [POST]: 'pending' });
    await openSheet();
    await fillQuote();

    await userEvent.press(send());

    expect(button('Enviando…')).toBeDisabled();
    expect(button('Cancelar')).toBeDisabled();
    expect(button('Cerrar')).toBeDisabled();
  });

  it('si falla, avisa en la hoja y conserva el importe', async () => {
    api({ [POST]: 'offline' });
    await openSheet();
    await fillQuote();

    await userEvent.press(send());

    expect(await screen.findByText(/Revise su internet/)).toBeVisible();
    expect(screen.getByLabelText('Importe *')).toHaveProp('value', '95.000');
    expect(send()).toBeEnabled();
  });

  it('al enviar, cierra, avisa y actualiza la lista', async () => {
    const { calls, bodies } = api({ [POST]: [201, {}] });
    await openSheet();
    await fillQuote();
    await fireEvent.changeText(
      screen.getByLabelText('Nota para el cliente (opcional)'),
      'Voy en camino',
    );
    const before = calls.filter((c) => c === 'GET /services/nearby').length;

    await userEvent.press(send());

    expect(await screen.findByText('Cotización enviada.')).toBeVisible();
    expect(screen.queryByText('Cotizar servicio')).not.toBeOnTheScreen();
    expect(bodies[calls.indexOf(POST)]).toEqual({
      amount: 95000,
      estimatedMinutes: 25,
      note: 'Voy en camino',
    });
    expect(calls.filter((c) => c === 'GET /services/nearby')).toHaveLength(
      before + 1,
    );
  });

  it('sin estar disponible, lleva a Disponibilidad', async () => {
    api({ [POST]: [409, { code: 'OPERATOR_NOT_AVAILABLE' }] });
    await openSheet();
    await fillQuote();

    await userEvent.press(send());

    expect(
      await screen.findByText('Póngase disponible para cotizar'),
    ).toBeVisible();
    await userEvent.press(button('Ir a Disponibilidad'));
    expect(screen.getByRole('tab', { name: 'Disponible' })).toBeSelected();
  });

  it('si no carga el tipo de vehículo, lo explica y lleva a cambiarlo', async () => {
    api({
      [NEARBY]: [200, [{ ...LIST[0], vehicleType: 'TRUCK_BUS' }]],
      [POST]: [409, { code: 'VEHICLE_TYPE_NOT_CARRIED' }],
    });
    await openSheet();
    await fillQuote();

    await userEvent.press(send());

    expect(
      await screen.findByText('No carga este tipo de vehículo'),
    ).toBeVisible();
    expect(
      screen.getByText(
        'Esta solicitud es de Camión o bus y no está en sus vehículos que carga. Si ya puede cargarlo, cámbielo en Cuenta y vuelva a cotizar.',
      ),
    ).toBeVisible();
    await userEvent.press(
      within(screen.getByTestId('alert-dialog')).getByRole('button', {
        name: 'Volver',
      }),
    );
    expect(
      screen.queryByText('No carga este tipo de vehículo'),
    ).not.toBeOnTheScreen();

    await userEvent.press(send());
    await screen.findByText('No carga este tipo de vehículo');
    await userEvent.press(button('Ir a vehículos que carga'));

    expect(await screen.findByText(EDIT_HINT)).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Cuenta' })).toBeSelected();
  });
});

describe('Fotos del cliente en la vista previa', () => {
  const withPhotos = [
    { ...service('s1', 'BREAKDOWN', 0), photos: [{ id: 'p1' }, { id: 'p2' }] },
    { ...service('s2', 'TRANSFER', 2), photos: [] },
  ];
  const width = Dimensions.get('window').width;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.prueba';
    gps(true);
    authStore.setState({ token: 'token-1' });
  });

  it('muestra las miniaturas de la solicitud que las tiene y las pide con la sesión', async () => {
    api({ [NEARBY]: [200, withPhotos] });
    await open();

    expect(await screen.findByText('Fotos del cliente')).toBeVisible();
    expect(button('Ampliar foto 1')).toBeVisible();
    expect(button('Ampliar foto 2')).toBeVisible();
    expect(screen.getAllByText('Fotos del cliente')).toHaveLength(1);
    expect(screen.getAllByTestId('photo-image')[0]!.props.source).toEqual({
      uri: 'http://localhost:3000/services/s1/photos/p1',
      headers: { Authorization: 'Bearer token-1' },
    });
  });

  it('una solicitud sin fotos no muestra nada extra', async () => {
    api();
    await open();
    await screen.findByText('Servicio s1');

    expect(screen.queryByText('Fotos del cliente')).toBeNull();
    expect(screen.queryByRole('button', { name: /Ampliar foto/ })).toBeNull();
  });

  it('al tocar una foto la abre a pantalla completa, con la otra a un deslizamiento', async () => {
    api({ [NEARBY]: [200, withPhotos] });
    await open();
    await userEvent.press(
      await screen.findByRole('button', { name: 'Ampliar foto 2' }),
    );

    expect(await screen.findByText('Foto del cliente · 2 de 2')).toBeVisible();
    expect(
      screen.getByText('Pellizque para acercar. Deslice para ver la otra.'),
    ).toBeVisible();

    fireEvent(screen.getByTestId('photo-pages'), 'momentumScrollEnd', {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        layoutMeasurement: { width, height: 600 },
      },
    });
    expect(await screen.findByText('Foto del cliente · 1 de 2')).toBeVisible();

    await userEvent.press(button('Cerrar'));
    expect(screen.queryByText('Foto del cliente · 1 de 2')).toBeNull();
  });

  it('una foto que no carga muestra un marcador y no rompe la pantalla', async () => {
    api({ [NEARBY]: [200, withPhotos] });
    await open();
    await userEvent.press(
      await screen.findByRole('button', { name: 'Ampliar foto 1' }),
    );

    fireEvent(screen.getAllByTestId('photo-full')[0]!, 'error');

    expect(await screen.findByText('No pudimos cargar la foto.')).toBeVisible();
    expect(button('Cerrar')).toBeVisible();
  });
});
