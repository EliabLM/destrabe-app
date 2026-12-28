import React from 'react';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import * as Location from 'expo-location';
import { OperatorTabs } from '../../src/navigation/OperatorTabs';
import { fakeApi } from '../helpers/fakeApi';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const ROAD = {
  id: 's1',
  type: 'BREAKDOWN',
  status: 'PENDING',
  originLat: 10.411,
  originLng: -75.51,
  destLat: 10.43,
  destLng: -75.54,
  distanceMeters: 4_249,
  distanceKind: 'ROAD',
  description: 'El carro no prende',
  vehicleType: 'CAR',
  vehicleDescription: 'Chevrolet Spark',
  createdAt: new Date(Date.now() - 2 * 60_000).toISOString(),
  quoteCount: 0,
};

const PRIVACY =
  'La ubicación exacta y los puntos de referencia aparecen cuando el cliente pague la reserva.';

function api(service: Record<string, unknown> = ROAD) {
  return fakeApi({
    'GET /api/me': [200, { operatorProfile: { available: false } }],
    'GET /services/nearby': [200, [service]],
    'GET /quotes/estimate': [
      200,
      { amount: 95000, commission: 9500, operatorAmount: 85500 },
    ],
    'POST /services/s1/quotes': [201, {}],
  });
}

const button = (name: string) => screen.getByRole('button', { name });

async function openPreview() {
  await render(
    <NavigationContainer>
      <OperatorTabs />
    </NavigationContainer>,
  );
  await userEvent.press(screen.getByRole('tab', { name: 'Cercanos' }));
  await screen.findByText('El carro no prende');
  await userEvent.press(button('Cotizar'));
}

describe('Vista previa antes de cotizar (#292)', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.prueba';
    jest
      .mocked(Location.requestForegroundPermissionsAsync)
      .mockResolvedValue({ granted: true } as never);
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue({
      coords: { latitude: 10.4, longitude: -75.51 },
    } as never);
  });

  it('la tarjeta dice los km de recogida a destino', async () => {
    api();
    await render(
      <NavigationContainer>
        <OperatorTabs />
      </NavigationContainer>,
    );
    await userEvent.press(screen.getByRole('tab', { name: 'Cercanos' }));

    expect(
      await screen.findByText(
        'A 1,2 km · 4,2 km de recogida a destino · Sin cotizaciones',
      ),
    ).toBeVisible();
  });

  it('muestra el mapa aproximado con A y B y los km por carretera', async () => {
    api();
    await openPreview();

    expect(screen.getByText('Solicitud')).toBeVisible();
    expect(screen.getByText('Puntos aproximados')).toBeVisible();
    expect(screen.getAllByTestId('mapbox-pin')).toHaveLength(2);
    expect(screen.getByText('4,2 km por carretera')).toBeVisible();
    expect(
      screen.getByText(
        'De la recogida al destino, con los puntos aproximados.',
      ),
    ).toBeVisible();
    expect(screen.getByText('Recogida')).toBeVisible();
    expect(screen.getByText('A 1,2 km de usted')).toBeVisible();
    expect(screen.getByText('Destino')).toBeVisible();
    expect(screen.getByText('Punto aproximado')).toBeVisible();
    expect(screen.getByText(PRIVACY)).toBeVisible();
    expect(screen.queryByText('Servicios cercanos')).not.toBeOnTheScreen();
  });

  it('si Mapbox falló, dice que la distancia es en línea recta', async () => {
    api({ ...ROAD, distanceMeters: 3_100, distanceKind: 'STRAIGHT_LINE' });
    await openPreview();

    expect(screen.getByText('3,1 km en línea recta')).toBeVisible();
    expect(
      screen.getByText(
        'Aproximada: no pudimos calcular la ruta. Por carretera suele ser más.',
      ),
    ).toBeVisible();
    expect(screen.queryByText(/por carretera$/)).not.toBeOnTheScreen();
  });

  it('una solicitud anterior sin destino se ve sin distancia', async () => {
    api({
      ...ROAD,
      destLat: null,
      destLng: null,
      distanceMeters: null,
      distanceKind: null,
    });
    await openPreview();

    expect(screen.getByText('Sin destino')).toBeVisible();
    expect(
      screen.getByText('Solicitud anterior al destino obligatorio'),
    ).toBeVisible();
    expect(screen.getAllByTestId('mapbox-pin')).toHaveLength(1);
    expect(
      screen.queryByText(/ km (por carretera|en línea recta)$/),
    ).toBeNull();
  });

  it('«Cotizar» abre la hoja con los km y al enviar vuelve a la lista', async () => {
    api();
    await openPreview();

    await userEvent.press(button('Cotizar'));
    expect(
      screen.getByText('Avería · Automóvil · Chevrolet Spark · 4,2 km'),
    ).toBeVisible();

    await userEvent.type(screen.getByLabelText('Importe *'), '95000');
    await userEvent.type(
      screen.getByLabelText('Minutos estimados de llegada *'),
      '25',
    );
    await userEvent.press(button('Enviar cotización'));

    expect(await screen.findByText('Cotización enviada.')).toBeVisible();
    expect(screen.queryByText('Puntos aproximados')).not.toBeOnTheScreen();
  });

  it('«Volver» regresa a la lista', async () => {
    api();
    await openPreview();

    await userEvent.press(button('Volver'));

    expect(screen.getByText('Servicios cercanos')).toBeVisible();
    expect(screen.queryByText('Puntos aproximados')).not.toBeOnTheScreen();
  });

  it('la hoja marca la distancia en línea recta', async () => {
    api({ ...ROAD, distanceMeters: 3_100, distanceKind: 'STRAIGHT_LINE' });
    await openPreview();

    await userEvent.press(button('Cotizar'));

    expect(
      screen.getByText(
        'Avería · Automóvil · Chevrolet Spark · 3,1 km en línea recta',
      ),
    ).toBeVisible();
  });

  it.each([
    ['iguales', 10.411, -75.51],
    ['muy cercanos', 10.4112, -75.5101],
  ])(
    'con A y B %s el mapa deja ver los dos círculos',
    async (_caso, destLat, destLng) => {
      api({ ...ROAD, destLat, destLng });
      await openPreview();

      const { bounds } = screen.getByTestId('mapbox-camera').props as {
        bounds: { ne: [number, number]; sw: [number, number] };
      };
      const radiusLat = 110 / 111_320;
      expect(bounds.ne[1] - bounds.sw[1]).toBeGreaterThanOrEqual(
        Math.abs(destLat - ROAD.originLat) + 2 * radiusLat,
      );
      expect(bounds.ne[0] - bounds.sw[0]).toBeGreaterThanOrEqual(
        Math.abs(destLng - ROAD.originLng) + 2 * radiusLat,
      );
    },
  );

  it('el botón atrás de Android no cierra la vista previa desde otra pestaña', async () => {
    const handlers = new Set<() => boolean | null | undefined>();
    jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_event, handler) => {
        handlers.add(handler);
        return { remove: () => handlers.delete(handler) };
      });
    const pressBack = () =>
      act(() => {
        [...handlers].reverse().some((handler) => handler());
      });
    api();
    await openPreview();

    await userEvent.press(screen.getByRole('tab', { name: 'Disponible' }));
    await pressBack();
    await userEvent.press(screen.getByRole('tab', { name: 'Cercanos' }));

    expect(screen.getByText('Puntos aproximados')).toBeVisible();

    await pressBack();

    expect(screen.queryByText('Puntos aproximados')).not.toBeOnTheScreen();
  });
});
