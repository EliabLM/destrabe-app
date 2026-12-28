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
import { OnboardingStack } from '../../src/navigation/OnboardingStack';
import { OperatorTabs } from '../../src/navigation/OperatorTabs';
import { authStore } from '../../src/stores/authStore';
import { featuresStore } from '../../src/stores/featuresStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const NEXT = 'Revise su internet e inténtelo de nuevo.';
const SERVICE = {
  id: 's1',
  type: 'BREAKDOWN',
  status: 'PENDING',
  originLat: 10.411,
  originLng: -75.51,
  description: 'Servicio s1',
  createdAt: '2026-12-07T10:00:00.000Z',
  quoteCount: 0,
};
const ACTIVE = {
  items: [
    {
      id: 's1',
      type: 'BREAKDOWN',
      status: 'ACTIVE',
      originLat: 10.411,
      originLng: -75.51,
      originAddress: null,
      destLat: null,
      destLng: null,
      destAddress: null,
      description: 'Servicio s1',
      vehicleType: 'CAR',
      vehicleDescription: 'Chevrolet Spark',
      createdAt: '2026-12-07T10:00:00.000Z',
      client: { name: 'Ana Ruiz', phoneNumber: '+573001112233' },
      payment: { status: 'CONFIRMED', amount: 95000 },
    },
  ],
  nextCursor: null,
};
const PAYMENT = {
  id: 'p1',
  status: 'CONFIRMED',
  amount: 95000,
  commission: 9500,
  operatorAmount: 85500,
};

const api = (routes: Record<string, Reply> = {}) =>
  fakeApi({
    'GET /api/me': [200, { operatorProfile: { available: false } }],
    'PATCH /api/operator/location': [200, {}],
    'GET /services/nearby': [200, [SERVICE]],
    'GET /quotes/estimate': [200, PAYMENT],
    'GET /api/operator/services': [200, ACTIVE],
    'GET /services/s1': [200, { id: 's1', payment: PAYMENT }],
    ...routes,
  });

async function open(tab = 'Disponible') {
  await render(
    <NavigationContainer>
      <OperatorTabs />
    </NavigationContainer>,
  );
  if (tab !== 'Disponible') {
    await userEvent.press(screen.getByRole('tab', { name: tab }));
  }
}

const press = (name: string) =>
  userEvent.press(screen.getByRole('button', { name }));
const alert = () => screen.getByRole('alert');
const noAlert = () => expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
const toggle = () => screen.getByRole('switch', { name: 'Disponible' });
const tapMap = () =>
  fireEvent(screen.getByTestId('mapbox-map'), 'press', {
    geometry: { type: 'Point', coordinates: [-75.5, 10.4] },
  });

beforeEach(() => {
  process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.prueba';
  featuresStore.setState({ features: ['serviciosOperador'] });
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockResolvedValue({ granted: true } as never);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue({
    coords: { latitude: 10.4, longitude: -75.51 },
  } as never);
});

describe('Disponibilidad', () => {
  it('si no se pudo cambiar, lo dice y el aviso se quita al reintentar', async () => {
    api({ 'PATCH /api/operator/location': 'offline' });
    await open();
    await screen.findByText('10.4000, -75.5100');

    await userEvent.press(toggle());

    expect(alert()).toHaveTextContent(
      `No se cambió su disponibilidad. ${NEXT}`,
    );

    api({ 'PATCH /api/operator/location': 'pending' });
    await userEvent.press(toggle());
    noAlert();
  });

  it('si no se pudo enviar el punto nuevo, no dice que cambió el estado', async () => {
    api({
      'GET /api/me': [200, { operatorProfile: { available: true } }],
      'PATCH /api/operator/location': 'offline',
    });
    await open();
    await screen.findByText('10.4000, -75.5100');

    await tapMap();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `No se actualizó su ubicación. ${NEXT}`,
    );
  });

  it('si no se pudo consultar, dice qué hacer y se quita al reintentar con éxito', async () => {
    api({ 'GET /api/me': 'offline' });
    await open();
    await screen.findByText('10.4000, -75.5100');
    expect(alert()).toHaveTextContent(
      `No pudimos consultar su disponibilidad. ${NEXT}`,
    );

    api({ 'GET /api/me': [200, { operatorProfile: { available: true } }] });
    await press('Reintentar');

    expect(
      await screen.findByText('Puede ver y cotizar servicios cercanos.'),
    ).toBeVisible();
    noAlert();
  });
});

describe('Servicios cercanos', () => {
  it('si no se actualizó la lista, ofrece reintentar y quita el aviso', async () => {
    jest.useFakeTimers();
    api();
    await open('Cercanos');
    await screen.findByText('Servicio s1');

    api({ 'GET /services/nearby': 'offline' });
    await act(() => jest.advanceTimersByTimeAsync(10_000));
    expect(alert()).toHaveTextContent(`No se actualizó la lista. ${NEXT}`);

    api({ 'GET /services/nearby': 'pending' });
    await press('Reintentar');
    noAlert();
    expect(screen.getByText('Servicio s1')).toBeVisible();
    jest.useRealTimers();
  });

  it('al reintentar la carga completa se limpia y se ve la carga', async () => {
    api({ 'GET /services/nearby': 'offline' });
    await open('Cercanos');
    await screen.findByText('No pudimos cargar los servicios');

    api({ 'GET /services/nearby': 'pending' });
    await press('Reintentar');

    expect(
      screen.queryByText('No pudimos cargar los servicios'),
    ).not.toBeOnTheScreen();
    expect(screen.getAllByLabelText('Cargando')).not.toHaveLength(0);
  });
});

describe('Hoja de cotizar', () => {
  async function openSheet() {
    await open('Cercanos');
    await screen.findByText('Servicio s1');
    await fireEvent.press(
      screen.getAllByRole('button', { name: 'Cotizar' })[0]!,
    );
    await press('Cotizar');
    await fireEvent.changeText(screen.getByLabelText('Importe *'), '95000');
    await fireEvent.changeText(
      screen.getByLabelText('Minutos estimados de llegada *'),
      '25',
    );
  }

  it('si no se envió, lo dice y el aviso se quita al reintentar', async () => {
    api({ 'POST /services/s1/quotes': 'offline' });
    await openSheet();
    await screen.findByText('$85.500');

    await press('Enviar cotización');
    expect(alert()).toHaveTextContent(`No se envió su cotización. ${NEXT}`);

    api({ 'POST /services/s1/quotes': 'pending' });
    await press('Enviar cotización');
    noAlert();
  });

  it('si no puede calcular lo que recibe, dice qué hacer', async () => {
    api({ 'GET /quotes/estimate': 'offline' });
    await openSheet();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No pudimos calcular cuánto recibe. Puede enviar su cotización o cambiar el importe para calcular de nuevo.',
    );
  });
});

describe('Servicio activo', () => {
  it('si no se completó, lo dice y el aviso se quita al reintentar', async () => {
    api({
      'PATCH /services/s1/status': [409, { code: 'PAYMENT_PENDING' }],
    });
    await open('Activo');
    await screen.findByText('Ana Ruiz');

    await press('Marcar completado');
    expect(screen.getAllByRole('alert').at(-1)).toHaveTextContent(
      'No se completó el servicio. El pago debe confirmarse antes de completar el servicio.',
    );

    api({ 'PATCH /services/s1/status': 'pending' });
    await press('Marcar completado');
    expect(
      screen.queryByText(/No se completó el servicio\./),
    ).not.toBeOnTheScreen();
  });

  it('al reintentar la carga completa se limpia y se ve la carga', async () => {
    api({ 'GET /api/operator/services': 'offline' });
    await open('Activo');
    await screen.findByText('No pudimos cargar su servicio');

    api({ 'GET /api/operator/services': 'pending' });
    await press('Reintentar');

    expect(
      screen.queryByText('No pudimos cargar su servicio'),
    ).not.toBeOnTheScreen();
    expect(screen.getByLabelText('Cargando')).toBeOnTheScreen();
  });
});

describe('Perfil de operador', () => {
  it('si no se creó, lo dice y el aviso se quita al reintentar', async () => {
    authStore.setState({
      token: 'token-1',
      user: { id: 'u1', phone: '+573001112233', role: UserRole.OPERATOR },
      hydrated: true,
      profileReady: false,
      sessionError: null,
    });
    fakeApi({
      'GET /api/me': [200, { user: {}, operatorProfile: null }],
      'POST /api/operator/profile': 'offline',
    });
    await render(
      <NavigationContainer>
        <OnboardingStack />
      </NavigationContainer>,
    );
    await userEvent.press(await screen.findByText('Continuar'));
    await fireEvent.changeText(
      screen.getByLabelText('Tipo de grúa *'),
      'Grúa de plataforma',
    );
    await fireEvent.changeText(screen.getByLabelText('Placa *'), 'tkm482');
    await userEvent.press(screen.getByRole('checkbox', { name: 'Automóvil' }));

    await press('Crear perfil');
    expect(alert()).toHaveTextContent(`No se creó su perfil. ${NEXT}`);

    fakeApi({ 'POST /api/operator/profile': 'pending' });
    await press('Crear perfil');
    noAlert();
  });
});
