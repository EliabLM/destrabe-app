import React from 'react';
import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import * as Location from 'expo-location';
import { OperatorTabs } from '../../src/navigation/OperatorTabs';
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
    coords: { latitude: 10.3997, longitude: -75.5144 },
  } as never);
}

const me = (available: boolean, lat: number | null = null): Reply => [
  200,
  {
    user: {},
    operatorProfile: {
      available,
      lastLatitude: lat,
      lastLongitude: lat == null ? null : -75.5,
    },
  },
];
const OFF_HELP = 'No puede cotizar mientras esté así.';
const ON_HELP = 'Puede ver y cotizar servicios cercanos.';
const UNKNOWN_HELP = 'Todavía no sabemos si está disponible.';
const NO_GPS =
  'No tenemos la ubicación del teléfono. Toque el mapa para marcar dónde está.';

const open = () =>
  render(
    <NavigationContainer>
      <OperatorTabs />
    </NavigationContainer>,
  );
const toggle = () => screen.getByRole('switch', { name: 'Disponible' });
const expectNoState = () => {
  expect(screen.getByText(UNKNOWN_HELP)).toBeVisible();
  expect(screen.queryByRole('switch')).not.toBeOnTheScreen();
  expect(screen.getAllByText('Disponible')).toHaveLength(1);
  expect(screen.queryByText('No disponible')).not.toBeOnTheScreen();
  expect(screen.queryByText(ON_HELP)).not.toBeOnTheScreen();
  expect(screen.queryByText(OFF_HELP)).not.toBeOnTheScreen();
};

describe('Disponibilidad', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.prueba';
    gps(true);
  });

  it('muestra el estado del servidor con su explicación', async () => {
    fakeApi({
      'GET /api/me': me(true),
      'PATCH /api/operator/location': [200, {}],
    });
    await open();

    expect(await screen.findByText(ON_HELP)).toBeVisible();
    expect(toggle()).toBeChecked();
    expect(
      screen.getAllByRole('heading', { name: 'Disponibilidad' }),
    ).toHaveLength(1);
    expect(screen.getAllByText('Disponibilidad')).toHaveLength(1);
  });

  it('activa con el punto del GPS y explica el estado nuevo', async () => {
    const { bodies } = fakeApi({
      'GET /api/me': me(false),
      'PATCH /api/operator/location': [200, {}],
    });
    await open();
    expect(await screen.findByText(OFF_HELP)).toBeVisible();
    await screen.findByText('10.3997, -75.5144');

    await userEvent.press(toggle());

    expect(await screen.findByText(ON_HELP)).toBeVisible();
    expect(bodies.at(-1)).toEqual({
      lastLatitude: 10.3997,
      lastLongitude: -75.5144,
      available: true,
    });
  });

  it('mientras guarda, el interruptor está ocupado', async () => {
    fakeApi({
      'GET /api/me': me(false),
      'PATCH /api/operator/location': 'pending',
    });
    await open();
    await screen.findByText('10.3997, -75.5144');

    await userEvent.press(toggle());

    expect(toggle()).toBeBusy();
    expect(toggle()).toBeDisabled();
  });

  it('si no se pudo guardar, avisa y no cambia', async () => {
    fakeApi({
      'GET /api/me': me(false),
      'PATCH /api/operator/location': 'offline',
    });
    await open();
    await screen.findByText('10.3997, -75.5144');

    await userEvent.press(toggle());

    expect(await screen.findByText(/Revise su internet/)).toBeVisible();
    expect(toggle()).not.toBeChecked();
  });

  it('sin ubicación avisa y no deja activarse hasta marcar el punto', async () => {
    gps(false);
    const { calls } = fakeApi({
      'GET /api/me': me(false),
      'PATCH /api/operator/location': [200, {}],
    });
    await open();
    expect(await screen.findByText(NO_GPS)).toBeVisible();

    await userEvent.press(toggle());

    expect(screen.getByText('Falta su ubicación')).toBeVisible();
    expect(calls).toEqual(['GET /api/me']);
    await userEvent.press(screen.getByRole('button', { name: 'Entendido' }));
    expect(screen.queryByText('Falta su ubicación')).not.toBeOnTheScreen();

    await fireEvent(screen.getByTestId('mapbox-map'), 'press', {
      geometry: { type: 'Point', coordinates: [-75.5, 10.4] },
    });
    await userEvent.press(toggle());
    expect(await screen.findByText(ON_HELP)).toBeVisible();
  });

  it('sin GPS se puede apagar con el último punto guardado', async () => {
    gps(false);
    const { bodies } = fakeApi({
      'GET /api/me': me(true, 10.41),
      'PATCH /api/operator/location': [200, {}],
    });
    await open();
    await screen.findByText(ON_HELP);

    await userEvent.press(toggle());

    expect(await screen.findByText(OFF_HELP)).toBeVisible();
    expect(bodies.at(-1)).toEqual({
      lastLatitude: 10.41,
      lastLongitude: -75.5,
      available: false,
    });
  });

  it('sin GPS ni punto guardado, apagar llega al servidor', async () => {
    gps(false);
    const { bodies } = fakeApi({
      'GET /api/me': me(true),
      'PATCH /api/operator/location': [200, {}],
    });
    await open();
    await screen.findByText(NO_GPS);

    await userEvent.press(toggle());

    expect(await screen.findByText(OFF_HELP)).toBeVisible();
    expect(bodies.at(-1)).toEqual({ available: false });
  });

  it('si no se pudo apagar sin punto, avisa y sigue disponible', async () => {
    gps(false);
    fakeApi({
      'GET /api/me': me(true),
      'PATCH /api/operator/location': 'offline',
    });
    await open();
    await screen.findByText(NO_GPS);

    await userEvent.press(toggle());

    expect(
      await screen.findByText(/No se cambió su disponibilidad\./),
    ).toBeVisible();
    expect(toggle()).toBeChecked();
    expect(screen.queryByText(OFF_HELP)).not.toBeOnTheScreen();
  });

  it('mientras consulta, no afirma ningún estado', async () => {
    const { calls } = fakeApi({ 'GET /api/me': 'pending' });
    await open();
    await screen.findByText('10.3997, -75.5144');

    expectNoState();
    expect(screen.getByText('Consultando su estado')).toBeVisible();

    await fireEvent(screen.getByTestId('mapbox-map'), 'press', {
      geometry: { type: 'Point', coordinates: [-75.5, 10.4] },
    });
    expect(calls).toEqual(['GET /api/me']);
  });

  it('si no se pudo consultar el estado, permite reintentar', async () => {
    fakeApi({ 'GET /api/me': 'offline' });
    await open();
    expect(
      await screen.findByText(/No pudimos consultar su disponibilidad\./),
    ).toBeVisible();
    expectNoState();
    expect(screen.getByText('Estado sin confirmar')).toBeVisible();

    fakeApi({
      'GET /api/me': me(true),
      'PATCH /api/operator/location': [200, {}],
    });
    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText(ON_HELP)).toBeVisible();
  });
});
