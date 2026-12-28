import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator } from 'expo-image-manipulator';
import * as Location from 'expo-location';
import { UserRole } from '@destrabe/shared';
import { ClientStack } from '../../src/navigation/ClientStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const permission = jest.mocked(Location.requestForegroundPermissionsAsync);

function gps(granted: boolean) {
  permission.mockResolvedValue({ granted } as never);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue({
    coords: { latitude: 10.4236, longitude: -75.5478 },
  } as never);
}

const ORIGIN = '10.4236, -75.5478';
const NO_PICKUP = 'Falta la recogida: tóquela en el mapa.';
const NO_DEST = 'Falta el destino: tóquelo en el mapa.';
const OUT =
  'Destrabe solo funciona en Colombia. Elija un punto dentro del país.';
const TIMEOUT =
  'Si no acepta una cotización en 15 minutos, la solicitud se cancela.';

const PHOTOS = { available: true, maxPerService: 3, maxBytes: 5 * 1024 * 1024 };

const api = (
  post?: Reply,
  extra: Record<string, Reply> = {},
  photos: Partial<typeof PHOTOS> = {},
) =>
  fakeApi({
    'GET /services': [200, { items: [], nextCursor: null }],
    'GET /api/photos': [200, { ...PHOTOS, ...photos }],
    ...(post && { 'POST /services': post }),
    ...extra,
  });
const posts = (calls: string[]) =>
  calls.filter((call) => call === 'POST /services').length;

async function open() {
  await render(
    <NavigationContainer>
      <ClientStack />
    </NavigationContainer>,
  );
  await userEvent.press(
    await screen.findByRole('button', { name: 'Pedir mi primer servicio' }),
  );
}

const submit = () => screen.getByRole('button', { name: 'Solicitar' });
const confirm = (what: 'recogida' | 'destino') =>
  screen.getByRole('button', { name: `Confirmar ${what}` });
const transfer = () =>
  userEvent.press(screen.getByRole('radio', { name: 'Traslado' }));
const point = (name: 'Recogida' | 'Destino') =>
  userEvent.press(screen.getByRole('radio', { name }));
const tapMap = (lng: number, lat: number) =>
  fireEvent(screen.getByTestId('mapbox-map'), 'press', {
    geometry: { type: 'Point', coordinates: [lng, lat] },
  });
const pin = (id: 'origin-pin' | 'dest-pin') =>
  screen.queryAllByTestId('mapbox-pin').find((p) => p.props.id === id);
const drag = (id: 'origin-pin' | 'dest-pin', lng: number, lat: number) =>
  fireEvent(pin(id)!, 'dragEnd', {
    geometry: { type: 'Point', coordinates: [lng, lat] },
  });
const description = () => screen.getByLabelText('Descripción');
const vehicle = (name: string) => screen.getByRole('radio', { name });
const brand = () => screen.getByLabelText('Marca y línea');
async function fillVehicle() {
  await userEvent.press(vehicle('Automóvil'));
  await userEvent.type(brand(), 'Chevrolet Spark');
}
const reference = (what: 'recogida' | 'destino') =>
  screen.getByLabelText(`Punto de referencia de la ${what} (opcional)`);
const NEAR_PUMP = 'Frente a la bomba Terpel';

async function bothPoints() {
  await screen.findByText(ORIGIN);
  await userEvent.press(confirm('recogida'));
  await tapMap(-75.5, 10.4);
  await userEvent.press(confirm('destino'));
}

describe('Nuevo servicio', () => {
  beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
  beforeEach(() => {
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.prueba';
    jest.clearAllMocks();
    gps(true);
    authStore.setState({
      token: 'token-1',
      user: { id: 'u1', phone: '+573001112233', role: UserRole.CLIENT },
      hydrated: true,
    });
  });

  it('abre en Varada, con la recogida (A) en el GPS y un solo mapa', async () => {
    api();

    await open();

    expect(await screen.findByText(ORIGIN)).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Varada' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Recogida' })).toBeChecked();
    expect(screen.getAllByTestId('mapbox-map')).toHaveLength(1);
    expect(within(pin('origin-pin')!).getByText('A')).toBeOnTheScreen();
    expect(pin('dest-pin')).toBeUndefined();
    expect(screen.getByText('Recogida en su ubicación')).toBeOnTheScreen();
    expect(confirm('recogida')).toBeEnabled();
  });

  it('al confirmar la recogida el mapa pasa a destino, y sin destino no deja solicitar', async () => {
    const { calls } = api([201, { id: 's1' }]);
    await open();
    await screen.findByText(ORIGIN);

    await userEvent.press(confirm('recogida'));

    expect(screen.getByRole('radio', { name: 'Destino' })).toBeChecked();
    expect(screen.getByText(NO_DEST)).toBeOnTheScreen();
    expect(confirm('destino')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Solicitar' })).toBeNull();
    expect(posts(calls)).toBe(0);
  });

  it('con los dos puntos muestra A y B y envía recogida y destino', async () => {
    const { calls, bodies } = api([201, { id: 's1' }]);
    await open();

    await bothPoints();

    expect(within(pin('origin-pin')!).getByText('A')).toBeOnTheScreen();
    expect(within(pin('dest-pin')!).getByText('B')).toBeOnTheScreen();
    expect(
      screen.getByText('Toque «Recogida» o «Destino» para corregir un punto.'),
    ).toBeOnTheScreen();
    expect(screen.getByText(TIMEOUT)).toBeOnTheScreen();
    await fillVehicle();
    await userEvent.press(submit());
    expect(bodies[calls.indexOf('POST /services')]).toEqual({
      type: 'BREAKDOWN',
      originLat: 10.4236,
      originLng: -75.5478,
      destLat: 10.4,
      destLng: -75.5,
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
    });
  });

  describe('punto de referencia (REQ-PR-004)', () => {
    it('pide uno por punto, con contador, y los envía', async () => {
      const { calls, bodies } = api([201, { id: 's1' }]);
      await open();
      await screen.findByText(ORIGIN);

      await userEvent.type(reference('recogida'), NEAR_PUMP);
      expect(screen.getByText('24/80')).toBeOnTheScreen();
      await userEvent.press(confirm('recogida'));
      await tapMap(-75.5, 10.4);
      await userEvent.type(reference('destino'), 'Taller Los Hermanos');
      await userEvent.press(confirm('destino'));
      await fillVehicle();
      await userEvent.press(submit());

      expect(bodies[calls.indexOf('POST /services')]).toMatchObject({
        originReference: NEAR_PUMP,
        destReference: 'Taller Los Hermanos',
      });
    });

    it('conserva el texto de la recogida al cambiar de punto', async () => {
      api();
      await open();
      await bothPoints();
      await point('Destino');
      await point('Recogida');

      expect(reference('recogida')).toHaveDisplayValue('');
      await userEvent.type(reference('recogida'), NEAR_PUMP);
      await point('Destino');
      await point('Recogida');

      expect(reference('recogida')).toHaveDisplayValue(NEAR_PUMP);
    });

    it('con más de 80 caracteres avisa cuántos quitar y no deja continuar', async () => {
      const { calls } = api([201, { id: 's1' }]);
      await open();
      await screen.findByText(ORIGIN);

      await userEvent.type(reference('recogida'), 'a'.repeat(92));

      expect(screen.getByText('92/80')).toBeOnTheScreen();
      expect(
        screen.getByText('Máximo 80 caracteres. Quite 12.'),
      ).toBeOnTheScreen();
      expect(confirm('recogida')).toBeDisabled();
      expect(posts(calls)).toBe(0);
    });

    it('sin texto no envía referencias', async () => {
      const { calls, bodies } = api([201, { id: 's1' }]);
      await open();
      await bothPoints();

      await fillVehicle();
      await userEvent.press(submit());

      const body = bodies[calls.indexOf('POST /services')] as object;
      expect(body).not.toHaveProperty('originReference');
      expect(body).not.toHaveProperty('destReference');
    });
  });

  it('tocar el mapa mueve el punto seleccionado', async () => {
    api();
    await open();
    await screen.findByText(ORIGIN);

    await tapMap(-75.51, 10.41);

    expect(screen.getByText('10.4100, -75.5100')).toBeOnTheScreen();
    expect(pin('dest-pin')).toBeUndefined();
  });

  it('arrastrar un pin mueve su punto', async () => {
    api();
    await open();
    await bothPoints();

    await drag('origin-pin', -75.6, 10.5);
    await drag('dest-pin', -75.7, 10.6);

    expect(screen.getByText('10.5000, -75.6000')).toBeOnTheScreen();
    expect(screen.getByText('10.6000, -75.7000')).toBeOnTheScreen();
  });

  it('tocar «Recogida» permite corregirla y se envía la nueva', async () => {
    const { calls, bodies } = api([201, { id: 's1' }]);
    await open();
    await bothPoints();

    await point('Recogida');
    await tapMap(-75.6, 10.5);
    await fillVehicle();
    await userEvent.press(submit());

    expect(bodies[calls.indexOf('POST /services')]).toMatchObject({
      originLat: 10.5,
      originLng: -75.6,
      destLat: 10.4,
      destLng: -75.5,
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
    });
  });

  it('en un Traslado la recogida no empieza en el GPS y la app dice qué falta', async () => {
    api();
    await open();
    await screen.findByText('Recogida en su ubicación');

    await transfer();

    expect(pin('origin-pin')).toBeUndefined();
    expect(
      screen.getByText(
        'Toque el mapa donde está el vehículo. Puede ser lejos de usted.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText(NO_PICKUP)).toBeOnTheScreen();
    expect(confirm('recogida')).toBeDisabled();
  });

  it('en un Traslado el botón de ubicación pone la recogida donde está la persona', async () => {
    api();
    await open();
    await screen.findByText(ORIGIN);
    await transfer();

    await userEvent.press(
      screen.getByRole('button', { name: 'Usar mi ubicación' }),
    );

    expect(await screen.findByText(ORIGIN)).toBeOnTheScreen();
    expect(within(pin('origin-pin')!).getByText('A')).toBeOnTheScreen();
  });

  it('el GPS no pisa un punto ya elegido', async () => {
    let resolve!: (value: { granted: boolean }) => void;
    permission.mockReturnValue(new Promise((r) => (resolve = r)) as never);
    api();
    await open();
    expect(screen.getByText('Buscando su ubicación…')).toBeOnTheScreen();

    await tapMap(-75.51, 10.41);
    await act(async () => resolve({ granted: true }));

    expect(screen.getByText('10.4100, -75.5100')).toBeOnTheScreen();
    expect(screen.queryByText(ORIGIN)).not.toBeOnTheScreen();
  });

  it('en un Traslado completo envía los dos puntos', async () => {
    const { calls, bodies } = api([201, { id: 's1' }]);
    await open();
    await screen.findByText(ORIGIN);
    await transfer();

    await tapMap(-75.55, 10.42);
    await userEvent.press(confirm('recogida'));
    await tapMap(-75.5, 10.4);
    await userEvent.press(confirm('destino'));
    await fillVehicle();
    await userEvent.press(submit());

    expect(bodies[calls.indexOf('POST /services')]).toEqual({
      type: 'TRANSFER',
      originLat: 10.42,
      originLng: -75.55,
      destLat: 10.4,
      destLng: -75.5,
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
    });
  });

  it('un punto fuera de Colombia no se guarda y se avisa', async () => {
    api();
    await open();
    await screen.findByText(ORIGIN);
    await userEvent.press(confirm('recogida'));

    await tapMap(-70.66, -33.44);

    expect(screen.getByText(OUT)).toBeOnTheScreen();
    expect(pin('dest-pin')).toBeUndefined();
    expect(confirm('destino')).toBeDisabled();
  });

  it('mientras busca la ubicación lo dice y no deja confirmar', async () => {
    permission.mockReturnValue(new Promise(() => {}));
    api();

    await open();

    expect(screen.getByText('Buscando su ubicación…')).toBeOnTheScreen();
    expect(confirm('recogida')).toBeDisabled();
  });

  it('sin GPS avisa y deja marcar el punto a mano', async () => {
    gps(false);
    api();
    await open();
    expect(
      await screen.findByText(
        'No tenemos la ubicación del teléfono. Marque la recogida en el mapa o active la ubicación en Ajustes.',
      ),
    ).toBeOnTheScreen();
    expect(confirm('recogida')).toBeDisabled();

    await tapMap(-75.5, 10.4);

    expect(confirm('recogida')).toBeEnabled();
  });

  it('pide el tipo de vehículo y la marca y línea', async () => {
    api();
    await open();
    await bothPoints();

    for (const name of [
      'Moto',
      'Automóvil',
      'Camioneta o SUV',
      'Van o microbús',
      'Camión o bus',
    ]) {
      expect(vehicle(name)).not.toBeChecked();
    }
    expect(
      screen.getByText('Incluye motocarro y cuatrimoto'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Incluye campero y picó')).toBeOnTheScreen();
    expect(
      screen.getByPlaceholderText('Ej.: Chevrolet Spark'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Sin año ni placa.')).toBeOnTheScreen();
  });

  it('sin vehículo no envía y dice qué falta', async () => {
    const { calls } = api([201, { id: 's1' }]);
    await open();
    await bothPoints();

    await userEvent.press(submit());

    expect(
      screen.getByText(
        'Faltan 2 datos: el tipo de vehículo y la marca y línea.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Elija el tipo de vehículo.')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Escriba la marca y la línea, por ejemplo «Renault Logan».',
      ),
    ).toBeOnTheScreen();
    expect(posts(calls)).toBe(0);
  });

  it('con solo espacios en la marca y línea falta ese dato', async () => {
    const { calls } = api([201, { id: 's1' }]);
    await open();
    await bothPoints();
    await userEvent.press(vehicle('Moto'));
    await userEvent.type(brand(), '   ');

    await userEvent.press(submit());

    expect(
      screen.getByText('Falta 1 dato: la marca y línea.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Elija el tipo de vehículo.')).toBeNull();
    expect(posts(calls)).toBe(0);
  });

  it('envía el tipo y la marca y línea recortada', async () => {
    const { calls, bodies } = api([201, { id: 's1' }]);
    await open();
    await bothPoints();
    await userEvent.press(vehicle('Camioneta o SUV'));
    await userEvent.type(brand(), '  Toyota Fortuner ');

    await userEvent.press(submit());

    expect(bodies[calls.indexOf('POST /services')]).toMatchObject({
      vehicleType: 'PICKUP_SUV',
      vehicleDescription: 'Toyota Fortuner',
    });
  });

  it('con una descripción muy larga dice cuánto lleva y no deja solicitar', async () => {
    api();
    await open();
    await bothPoints();
    const long = 'a'.repeat(512);

    await fireEvent.changeText(description(), long);

    expect(description()).toHaveProp('value', long);
    expect(screen.getByText('512/500')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'La descripción admite máximo 500 caracteres (lleva 512).',
      ),
    ).toBeOnTheScreen();
    expect(submit()).toBeDisabled();
  });

  it('mientras envía lo dice y no deja repetir', async () => {
    const { calls } = api('pending');
    await open();
    await bothPoints();

    await fillVehicle();
    await userEvent.press(submit());

    const sending = screen.getByRole('button', { name: 'Solicitando…' });
    expect(sending).toBeDisabled();
    await userEvent.press(sending);
    expect(posts(calls)).toBe(1);
    expect(description()).toHaveProp('editable', false);
  });

  it('dos toques seguidos, antes de redibujar, envían una sola vez', async () => {
    const { calls } = api('pending');
    await open();
    await bothPoints();
    await fillVehicle();
    const press = submit().props.onClick;

    await act(async () => {
      const event = { nativeEvent: {} };
      press(event);
      press(event);
    });

    expect(posts(calls)).toBe(1);
  });

  it('al enviar vuelve a Mis servicios', async () => {
    api([201, { id: 's1' }]);
    await open();
    await bothPoints();

    await fillVehicle();
    await userEvent.press(submit());

    expect(await screen.findByText('Aún no tiene servicios')).toBeOnTheScreen();
  });

  it('si no se pudo enviar, lo dice y deja reintentar', async () => {
    const { calls } = api('offline');
    await open();
    await bothPoints();

    await fillVehicle();
    await userEvent.press(submit());

    expect(
      await screen.findByText(
        'Sin conexión. Revise su internet e inténtelo de nuevo.',
      ),
    ).toBeOnTheScreen();
    await userEvent.press(submit());
    expect(posts(calls)).toBe(2);
  });

  it('con los dos puntos la cámara muestra ambos', async () => {
    api();
    await open();

    await bothPoints();

    expect(screen.getByTestId('mapbox-camera').props.bounds).toMatchObject({
      ne: [-75.5, 10.4236],
      sw: [-75.5478, 10.4],
    });
  });

  it('un toque hecho mientras llega la lectura de «Usar mi ubicación» no se pisa', async () => {
    api();
    await open();
    await screen.findByText(ORIGIN);
    let resolve!: (value: { granted: boolean }) => void;
    permission.mockReturnValueOnce(new Promise((r) => (resolve = r)) as never);
    await userEvent.press(
      screen.getByRole('button', { name: 'Usar mi ubicación' }),
    );

    await tapMap(-75.51, 10.41);
    await act(async () => resolve({ granted: true }));

    expect(screen.getByText('10.4100, -75.5100')).toBeOnTheScreen();
    expect(screen.queryByText(ORIGIN)).not.toBeOnTheScreen();
  });

  it('al pasar a Traslado desde Destino sigue diciendo que falta la recogida', async () => {
    api();
    await open();
    await screen.findByText(ORIGIN);
    await userEvent.press(confirm('recogida'));

    await transfer();

    expect(screen.getByText(NO_PICKUP)).toBeOnTheScreen();
    expect(screen.getByText(NO_DEST)).toBeOnTheScreen();
  });

  it('un GPS fuera de Colombia no se guarda y se avisa', async () => {
    permission.mockResolvedValue({ granted: true } as never);
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue({
      coords: { latitude: -33.44, longitude: -70.66 },
    } as never);
    api();

    await open();

    expect(await screen.findByText(OUT)).toBeOnTheScreen();
    expect(pin('origin-pin')).toBeUndefined();
  });

  it.each([
    ['en un Traslado', async () => transfer()],
    ['en Destino', async () => point('Destino')],
  ])('«Usar mi ubicación» sin GPS avisa %s', async (_name, go) => {
    api();
    await open();
    await screen.findByText(ORIGIN);
    await go();
    gps(false);

    await userEvent.press(
      screen.getByRole('button', { name: 'Usar mi ubicación' }),
    );

    expect(
      await screen.findByText(
        'No tenemos la ubicación del teléfono. Marque el punto en el mapa o active la ubicación en Ajustes.',
      ),
    ).toBeOnTheScreen();
  });

  it('sin token de Mapbox muestra el aviso y no deja solicitar', async () => {
    delete process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
    api();
    await open();

    expect(
      screen.getByText('Mapa no disponible: falta EXPO_PUBLIC_MAPBOX_TOKEN.'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Solicitar' })).toBeNull();
  });

  describe('fotos', () => {
    const NOTICE =
      'La verán los operadores cercanos. Evite que salgan personas o la placa.';
    const photo = (name: string, width = 4000, height = 3000) => ({
      canceled: false,
      assets: [{ uri: `file:///${name}.jpg`, width, height }],
    });
    const take = () =>
      userEvent.press(screen.getByRole('button', { name: 'Tomar foto' }));
    const gallery = () =>
      userEvent.press(screen.getByRole('button', { name: 'Galería' }));
    const defaultManipulate = jest
      .mocked(ImageManipulator.manipulate)
      .getMockImplementation();
    const uploads = (calls: string[]) =>
      calls.filter((call) => call === 'POST /services/s1/photos');

    beforeEach(() => {
      jest
        .mocked(ImagePicker.requestCameraPermissionsAsync)
        .mockResolvedValue({ granted: true } as never);
      jest
        .mocked(ImagePicker.launchCameraAsync)
        .mockResolvedValue({ canceled: true } as never);
      jest
        .mocked(ImagePicker.launchImageLibraryAsync)
        .mockResolvedValue({ canceled: true } as never);
      jest.mocked(ImageManipulator.manipulate).mockClear();
      jest
        .mocked(ImageManipulator.manipulate)
        .mockImplementation(defaultManipulate!);
      global.fetch = jest.fn(async (uri: string) => ({
        blob: async () => ({ from: uri }),
      })) as never;
    });

    it('ya no pide un enlace y avisa quién verá las fotos antes de agregar', async () => {
      api();
      await open();

      expect(await screen.findByText('Fotos (opcional)')).toBeOnTheScreen();
      expect(screen.queryByLabelText('Foto (enlace, opcional)')).toBeNull();
      expect(screen.getByText('0 de 3')).toBeOnTheScreen();
      expect(screen.getByText(NOTICE)).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Tomar foto' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Galería' })).toBeEnabled();
    });

    it('si el servidor no tiene fotos, no muestra la opción', async () => {
      api(undefined, {}, { available: false });
      await open();
      await screen.findByText(ORIGIN);

      expect(screen.queryByText('Fotos (opcional)')).toBeNull();
      expect(screen.queryByText(NOTICE)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Tomar foto' })).toBeNull();
    });

    it('si no se sabe si hay fotos, tampoco muestra la opción', async () => {
      fakeApi({
        'GET /services': [200, { items: [], nextCursor: null }],
        'GET /api/photos': 'offline',
      });
      await open();
      await screen.findByText(ORIGIN);

      expect(screen.queryByRole('button', { name: 'Tomar foto' })).toBeNull();
    });

    it('toma una foto, la reduce a 1600 px y la muestra con su contador', async () => {
      api();
      await open();
      await screen.findByText('Fotos (opcional)');
      jest
        .mocked(ImagePicker.launchCameraAsync)
        .mockResolvedValue(photo('a', 4000, 3000) as never);

      await take();

      expect(await screen.findByLabelText('Foto 1')).toBeOnTheScreen();
      expect(screen.getByText('1 de 3')).toBeOnTheScreen();
      const context = jest.mocked(ImageManipulator.manipulate).mock.results[0]
        .value;
      expect(ImageManipulator.manipulate).toHaveBeenCalledWith('file:///a.jpg');
      expect(context.resize).toHaveBeenCalledWith({ width: 1600 });
    });

    it('una foto vertical se reduce por el alto, y una pequeña no se agranda', async () => {
      api();
      await open();
      await screen.findByText('Fotos (opcional)');
      jest
        .mocked(ImagePicker.launchCameraAsync)
        .mockResolvedValueOnce(photo('v', 3000, 4000) as never)
        .mockResolvedValueOnce(photo('p', 800, 600) as never);

      await take();
      await screen.findByLabelText('Foto 1');
      await take();
      await screen.findByLabelText('Foto 2');

      const [vertical, small] = jest
        .mocked(ImageManipulator.manipulate)
        .mock.results.map((r) => r.value);
      expect(vertical.resize).toHaveBeenCalledWith({ height: 1600 });
      expect(small.resize).not.toHaveBeenCalled();
    });

    it('elige de la galería hasta completar 3 y entonces oculta los botones', async () => {
      api();
      await open();
      await screen.findByText('Fotos (opcional)');
      jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
        canceled: false,
        assets: ['a', 'b', 'c', 'd'].map((n) => ({
          uri: `file:///${n}.jpg`,
          width: 1000,
          height: 800,
        })),
      } as never);

      await gallery();

      expect(await screen.findByText('3 de 3')).toBeOnTheScreen();
      expect(screen.getAllByLabelText(/^Foto \d$/)).toHaveLength(3);
      expect(screen.queryByRole('button', { name: 'Galería' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Tomar foto' })).toBeNull();
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          mediaTypes: ['images'],
          allowsMultipleSelection: true,
          selectionLimit: 3,
        }),
      );
    });

    const slowReduction = () => {
      const release: (() => void)[] = [];
      jest.mocked(ImageManipulator.manipulate).mockImplementation(((
        uri: string,
      ) => {
        const context = {
          resize: jest.fn(() => context),
          renderAsync: async () => ({
            saveAsync: () =>
              new Promise((resolve) => {
                release.push(() => resolve({ uri: `reducida:${uri}` }));
              }),
          }),
        };
        return context;
      }) as never);
      return release;
    };

    it('reduce las fotos de una en una', async () => {
      api();
      await open();
      await screen.findByText('Fotos (opcional)');
      const release = slowReduction();
      jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
        canceled: false,
        assets: ['a', 'b'].map((n) => ({
          uri: `file:///${n}.jpg`,
          width: 4000,
          height: 3000,
        })),
      } as never);

      await gallery();
      await waitFor(() => expect(release).toHaveLength(1));
      expect(ImageManipulator.manipulate).toHaveBeenCalledTimes(1);
      release[0]();
      await waitFor(() => expect(release).toHaveLength(2));
      release[1]();

      expect(await screen.findByLabelText('Foto 2')).toBeOnTheScreen();
    });

    it('«Solicitar» espera mientras se reduce una foto', async () => {
      api();
      await open();
      await screen.findByText('Fotos (opcional)');
      await bothPoints();
      await fillVehicle();
      await waitFor(() => expect(submit()).toBeEnabled());
      const release = slowReduction();
      jest
        .mocked(ImagePicker.launchCameraAsync)
        .mockResolvedValue(photo('a') as never);

      await take();
      await waitFor(() => expect(release).toHaveLength(1));
      expect(submit()).toBeDisabled();
      release[0]();

      expect(await screen.findByLabelText('Foto 1')).toBeOnTheScreen();
      expect(submit()).toBeEnabled();
    });

    it('si cancela el selector no agrega nada', async () => {
      api();
      await open();
      await screen.findByText('Fotos (opcional)');

      await take();

      expect(screen.getByText('0 de 3')).toBeOnTheScreen();
    });

    it('quita una foto antes de enviar', async () => {
      api();
      await open();
      await screen.findByText('Fotos (opcional)');
      jest
        .mocked(ImagePicker.launchCameraAsync)
        .mockResolvedValue(photo('a') as never);
      await take();
      await screen.findByLabelText('Foto 1');

      await userEvent.press(
        screen.getByRole('button', { name: 'Quitar foto 1' }),
      );

      expect(screen.queryByLabelText('Foto 1')).toBeNull();
      expect(screen.getByText('0 de 3')).toBeOnTheScreen();
    });

    it('si niega la cámara lo explica, abre Ajustes y deja enviar sin fotos', async () => {
      const openSettings = jest
        .spyOn(Linking, 'openSettings')
        .mockResolvedValue();
      const { calls } = api([201, { id: 's1' }]);
      jest
        .mocked(ImagePicker.requestCameraPermissionsAsync)
        .mockResolvedValue({ granted: false, canAskAgain: false } as never);
      await open();
      await screen.findByText('Fotos (opcional)');

      await take();

      expect(
        await screen.findByText(
          /Destrabe no tiene permiso para usar la cámara\. Puede enviar la solicitud sin fotos, o activarlo en Ajustes › Destrabe › Cámara\./,
        ),
      ).toBeOnTheScreen();
      expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
      await userEvent.press(
        screen.getByRole('button', { name: 'Abrir Ajustes' }),
      );
      expect(openSettings).toHaveBeenCalledTimes(1);
      await bothPoints();
      await fillVehicle();
      expect(submit()).toBeEnabled();
      await userEvent.press(submit());
      expect(posts(calls)).toBe(1);
    });

    it('crea la solicitud primero, sube cada foto y abre el detalle', async () => {
      const { calls, bodies } = api([201, { id: 's1' }], {
        'POST /services/s1/photos': [201, { id: 'p1' }],
        'GET /services/s1': [
          200,
          {
            id: 's1',
            type: 'BREAKDOWN',
            status: 'PENDING',
            originLat: 10.4,
            originLng: -75.5,
            photos: [],
          },
        ],
        'GET /services/s1/quotes': [200, []],
        'GET /services/s1/cancellation': 'pending',
      });
      await open();
      await screen.findByText('Fotos (opcional)');
      jest
        .mocked(ImagePicker.launchCameraAsync)
        .mockResolvedValueOnce(photo('a') as never)
        .mockResolvedValueOnce(photo('b') as never);
      await take();
      await screen.findByLabelText('Foto 1');
      await take();
      await screen.findByLabelText('Foto 2');
      await bothPoints();
      await fillVehicle();

      await userEvent.press(submit());

      await waitFor(() => expect(uploads(calls)).toHaveLength(2));
      expect(posts(calls)).toBe(1);
      expect(calls.indexOf('POST /services')).toBeLessThan(
        calls.indexOf('POST /services/s1/photos'),
      );
      expect(bodies.filter((b) => b && 'from' in (b as object))).toEqual([
        { from: 'reducida:file:///a.jpg' },
        { from: 'reducida:file:///b.jpg' },
      ]);
      expect(bodies[calls.indexOf('POST /services')]).not.toHaveProperty(
        'photoUrl',
      );
      expect(
        await screen.findByText('Esperando cotizaciones'),
      ).toBeOnTheScreen();
    });
  });
});
