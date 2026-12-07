import React, { useState } from 'react';
import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import * as Location from 'expo-location';
import { MapPicker } from '../../src/components/MapPicker';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const permission = jest.mocked(Location.requestForegroundPermissionsAsync);
const lastKnown = jest.mocked(Location.getLastKnownPositionAsync);

function gps(granted: boolean) {
  permission.mockResolvedValue({ granted } as never);
  lastKnown.mockResolvedValue({
    coords: { latitude: 10.4236, longitude: -75.5478 },
  } as never);
}

function Controlled({ useGps }: { useGps?: boolean }) {
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  return (
    <MapPicker
      label="Origen *"
      hint="Dónde está el vehículo."
      latitude={point?.lat ?? null}
      longitude={point?.lng ?? null}
      onPick={(lat, lng) => setPoint({ lat, lng })}
      useGps={useGps}
    />
  );
}

const tapMap = () =>
  fireEvent(screen.getByTestId('mapbox-map'), 'press', {
    geometry: { type: 'Point', coordinates: [-75.5, 10.4] },
  });
const NO_GPS =
  'No tenemos la ubicación del teléfono. Toque el mapa para marcar dónde está.';
const EMPTY = 'Toque el mapa para elegir la ubicación';
const gpsButton = () =>
  screen.getByRole('button', { name: 'Usar mi ubicación' });

describe('MapPicker', () => {
  beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
  beforeEach(() => {
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.prueba';
    jest.clearAllMocks();
  });

  it('avisa que está buscando la ubicación', async () => {
    permission.mockReturnValue(new Promise(() => {}));

    await render(<Controlled />);

    expect(screen.getByText('Buscando su ubicación…')).toBeOnTheScreen();
  });

  it('propone la posición del GPS', async () => {
    gps(true);

    await render(<Controlled />);

    expect(await screen.findByText('10.4236, -75.5478')).toBeOnTheScreen();
    expect(screen.getByText('Origen *')).toBeOnTheScreen();
    expect(screen.getByText('Dónde está el vehículo.')).toBeOnTheScreen();
    expect(screen.queryByText(NO_GPS)).not.toBeOnTheScreen();
  });

  it('sin ubicación pide marcarla y toma el punto tocado', async () => {
    gps(false);
    await render(<Controlled />);
    expect(await screen.findByText(NO_GPS)).toBeOnTheScreen();
    expect(screen.getByText(EMPTY)).toBeOnTheScreen();

    await tapMap();

    expect(screen.getByText('10.4000, -75.5000')).toBeOnTheScreen();
    expect(screen.queryByText(NO_GPS)).not.toBeOnTheScreen();
  });

  it('marca el punto con un pin cuya punta señala el lugar', async () => {
    gps(true);

    await render(<Controlled />);
    await screen.findByText('10.4236, -75.5478');

    const pin = screen.getByTestId('mapbox-pin');
    // La punta está abajo y al centro: ahí se ancla.
    expect(pin).toHaveProp('anchor', { x: 0.5, y: 1 });
    expect(pin).toHaveProp('coordinate', [-75.5478, 10.4236]);
  });

  it('el botón vuelve a la ubicación del teléfono', async () => {
    gps(true);
    await render(<Controlled />);
    await screen.findByText('10.4236, -75.5478');
    await tapMap();

    await userEvent.press(gpsButton());

    expect(await screen.findByText('10.4236, -75.5478')).toBeOnTheScreen();
  });

  it('si el botón no consigue la ubicación, lo dice', async () => {
    gps(true);
    await render(<Controlled />);
    await screen.findByText('10.4236, -75.5478');
    gps(false);

    await userEvent.press(gpsButton());

    expect(await screen.findByText(NO_GPS)).toBeOnTheScreen();
    expect(screen.getByText('10.4236, -75.5478')).toBeOnTheScreen();
  });

  it('sin GPS (p. ej. el destino) no pide permiso', async () => {
    await render(<Controlled useGps={false} />);

    expect(screen.getByText(EMPTY)).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
    expect(permission).not.toHaveBeenCalled();
  });

  it('sin token muestra el marcador de posición', async () => {
    delete process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
    gps(false);

    await render(<Controlled />);

    expect(
      screen.getByText('Mapa no disponible: falta EXPO_PUBLIC_MAPBOX_TOKEN.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('mapbox-map')).not.toBeOnTheScreen();
  });
});
