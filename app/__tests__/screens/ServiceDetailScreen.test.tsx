import React from 'react';
import {
  act,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import { ClientStack } from '../../src/navigation/ClientStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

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

/** Lo que responde la API al abrir el detalle. */
const detail = (
  svc: Reply = [200, service()],
  quotes: Reply = [200, []],
  extra: Record<string, Reply> = {},
) => fakeApi({ [SERVICE]: svc, [QUOTES]: quotes, ...extra });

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
  authStore.setState({
    token: 'token-1',
    user: { id: 'u1', phone: '+573001112233', role: UserRole.CLIENT },
    hydrated: true,
  });
});
afterEach(() => jest.useRealTimers());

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
      screen.getByText('Error del servidor. Inténtelo más tarde.'),
    ).toBeOnTheScreen();
    detail();

    await userEvent.press(button('Reintentar'));

    expect(await screen.findByText('El carro no prende.')).toBeOnTheScreen();
  });
});
