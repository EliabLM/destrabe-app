import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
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
const NO_DEST = 'Marque el destino en el mapa para continuar.';
const TIMEOUT =
  'Si no acepta una cotización en 15 minutos, la solicitud se cancela.';

const api = (post?: Reply) =>
  fakeApi({
    'GET /services': [200, { items: [], nextCursor: null }],
    ...(post && { 'POST /services': post }),
  });
const posts = (calls: string[]) =>
  calls.filter((call) => call === 'POST /services').length;

/** Llega a Nuevo servicio como una persona: desde la lista vacía. */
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
const transfer = () =>
  userEvent.press(screen.getByRole('radio', { name: 'Traslado' }));
const tapMap = (index: number, lng: number, lat: number) =>
  fireEvent(screen.getAllByTestId('mapbox-map')[index]!, 'press', {
    geometry: { type: 'Point', coordinates: [lng, lat] },
  });
const description = () => screen.getByLabelText('Descripción');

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

  it('abre en Avería, con el origen del GPS', async () => {
    api();

    await open();

    expect(await screen.findByText(ORIGIN)).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Avería' })).toBeChecked();
    expect(
      screen.getByText('Mueva el pin al lugar donde necesita la grúa.'),
    ).toBeOnTheScreen();
    expect(screen.getByText(TIMEOUT)).toBeOnTheScreen();
    expect(submit()).toBeEnabled();
  });

  it('en un Traslado no deja solicitar sin destino', async () => {
    const { calls, bodies } = api([201, { id: 's1' }]);
    await open();
    await screen.findByText(ORIGIN);

    await transfer();

    expect(screen.getByText('Dónde está el vehículo.')).toBeOnTheScreen();
    expect(screen.getByText('A dónde lo llevamos.')).toBeOnTheScreen();
    expect(screen.getByText(NO_DEST)).toBeOnTheScreen();
    expect(submit()).toBeDisabled();

    await tapMap(1, -75.5, 10.4);

    expect(screen.queryByText(NO_DEST)).not.toBeOnTheScreen();
    expect(submit()).toBeEnabled();
    await userEvent.press(submit());
    expect(bodies[calls.indexOf('POST /services')]).toEqual({
      type: 'TRANSFER',
      originLat: 10.4236,
      originLng: -75.5478,
      destLat: 10.4,
      destLng: -75.5,
    });
  });

  it('mientras busca la ubicación lo dice y no deja solicitar', async () => {
    permission.mockReturnValue(new Promise(() => {}));
    api();

    await open();

    expect(screen.getByText('Buscando su ubicación…')).toBeOnTheScreen();
    expect(submit()).toBeDisabled();
  });

  it('sin GPS avisa y deja marcar el punto a mano', async () => {
    gps(false);
    api();
    await open();
    expect(
      await screen.findByText(
        'No tenemos la ubicación del teléfono. Toque el mapa para marcar dónde está.',
      ),
    ).toBeOnTheScreen();
    expect(submit()).toBeDisabled();

    await tapMap(0, -75.5, 10.4);

    expect(submit()).toBeEnabled();
  });

  it('con una descripción muy larga dice cuánto lleva y no deja solicitar', async () => {
    api();
    await open();
    await screen.findByText(ORIGIN);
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
    await screen.findByText(ORIGIN);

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
    await screen.findByText(ORIGIN);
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
    await screen.findByText(ORIGIN);

    await userEvent.press(submit());

    expect(await screen.findByText('Aún no tiene servicios')).toBeOnTheScreen();
  });

  it('si no se pudo enviar, lo dice y deja reintentar', async () => {
    const { calls } = api('offline');
    await open();
    await screen.findByText(ORIGIN);

    await userEvent.press(submit());

    expect(
      await screen.findByText(
        'Sin conexión. Revise su internet e inténtelo de nuevo.',
      ),
    ).toBeOnTheScreen();
    await userEvent.press(submit());
    expect(posts(calls)).toBe(2);
  });

  it('avisa en la pantalla si el enlace de la foto no sirve', async () => {
    const { calls } = api();
    await open();
    await screen.findByText(ORIGIN);
    await userEvent.type(
      screen.getByLabelText('Foto (enlace, opcional)'),
      'http://ejemplo.com/foto.jpg',
    );

    await userEvent.press(submit());

    expect(screen.getByText(/Revise estos campos/)).toBeOnTheScreen();
    expect(posts(calls)).toBe(0);
  });

  it('sin token de Mapbox muestra el marcador y deja pedir una Avería', async () => {
    delete process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
    const { calls } = api([201, { id: 's1' }]);
    await open();
    expect(
      screen.getByText('Mapa no disponible: falta EXPO_PUBLIC_MAPBOX_TOKEN.'),
    ).toBeOnTheScreen();

    await userEvent.press(submit());

    expect(posts(calls)).toBe(1);
  });
});
