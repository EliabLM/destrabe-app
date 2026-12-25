import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import { ClientStack } from '../../src/navigation/ClientStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: async () => ({ granted: false }),
}));

const service = (id: string, extra: object = {}) => ({
  id,
  type: 'BREAKDOWN',
  status: 'PENDING',
  originLat: 10.4236,
  originLng: -75.5478,
  description: `Servicio ${id}`,
  createdAt: new Date(2026, 8, 30, 8, 0).toISOString(),
  ...extra,
});

const page = (items: object[], nextCursor: string | null = null): Reply => [
  200,
  { items, nextCursor },
];

const list = (reply: Reply) => fakeApi({ 'GET /services': reply });

const open = () =>
  render(
    <NavigationContainer>
      <ClientStack />
    </NavigationContainer>,
  );

const newButton = () =>
  screen.queryByRole('button', { name: 'Nuevo servicio' });
const retry = () => screen.getByRole('button', { name: 'Reintentar' });
const onNewService = () => screen.findByText('Tipo de servicio');
const endReached = () =>
  fireEvent(screen.getByText('Servicio s1'), 'endReached');
const MORE_FAILED = 'No pudimos cargar más servicios.';

describe('Mis servicios', () => {
  beforeEach(() => {
    authStore.setState({
      token: 'token-1',
      user: { id: 'u1', phone: '+573001112233', role: UserRole.CLIENT },
      hydrated: true,
    });
  });
  afterEach(() => jest.useRealTimers());

  it('muestra tipo, estado, fecha y lugar de cada servicio', async () => {
    list(page([service('s1', { type: 'TRANSFER', status: 'QUOTED' })]));

    await open();

    expect(await screen.findByText('Servicio s1')).toBeOnTheScreen();
    expect(screen.getByText('Traslado')).toBeOnTheScreen();
    expect(screen.getByText('Cotizado')).toBeOnTheScreen();
    expect(screen.getByText('30-sept-2026')).toBeOnTheScreen();
    expect(screen.getByText('10.4236, -75.5478')).toBeOnTheScreen();
  });

  it('por confirmar dice cuánto queda y abre el pago', async () => {
    jest.useFakeTimers();
    const dueAt = new Date(Date.now() + 440_000).toISOString();
    const waiting = { status: 'AWAITING_PAYMENT', paymentDueAt: dueAt };
    fakeApi({
      'GET /services': page([service('s1', waiting), service('s2')]),
      'GET /services/s1': [
        200,
        service('s1', {
          status: 'AWAITING_PAYMENT',
          operator: { truckType: 'Grúa de plataforma' },
          payment: {
            id: 'p1',
            status: 'PENDING',
            amount: 95000,
            commission: 9500,
            operatorAmount: 85500,
            dueAt,
          },
        }),
      ],
    });
    await open();
    expect(
      await screen.findByText('Pague la reserva: quedan 7:20'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Por confirmar')).toBeOnTheScreen();

    await act(() => jest.advanceTimersByTimeAsync(1000));
    expect(screen.getByText('Pague la reserva: quedan 7:19')).toBeOnTheScreen();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByText('Servicio s1'));

    expect(await screen.findByText('Pagar reserva $9.500')).toBeOnTheScreen();
  });

  it('si el plazo se cumplió con la lista abierta, lo dice', async () => {
    list(
      page([
        service('s1', {
          status: 'AWAITING_PAYMENT',
          paymentDueAt: new Date(Date.now() - 1000).toISOString(),
        }),
      ]),
    );
    await open();

    expect(
      await screen.findByText('Se cumplió el plazo para pagar la reserva'),
    ).toBeOnTheScreen();
  });

  it('mientras carga muestra el esqueleto', async () => {
    list('pending');

    await open();

    expect(
      screen.getAllByRole('progressbar', { name: 'Cargando' }).length,
    ).toBeGreaterThan(0);
    expect(newButton()).not.toBeOnTheScreen();
  });

  it('con servicios deja pedir uno nuevo', async () => {
    list(page([service('s1')]));
    await open();
    await screen.findByText('Servicio s1');

    await userEvent.press(newButton()!);

    expect(await onNewService()).toBeOnTheScreen();
  });

  it('sin servicios invita a pedir el primero', async () => {
    list(page([]));
    await open();
    expect(await screen.findByText('Aún no tiene servicios')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Cuando pida una grúa, aquí verá su estado y las cotizaciones que reciba.',
      ),
    ).toBeOnTheScreen();
    expect(newButton()).not.toBeOnTheScreen();

    await userEvent.press(
      screen.getByRole('button', { name: 'Pedir mi primer servicio' }),
    );

    expect(await onNewService()).toBeOnTheScreen();
  });

  it('sin conexión lo avisa y deja reintentar', async () => {
    list('offline');
    await open();
    expect(await screen.findByText('Sin conexión')).toBeOnTheScreen();
    expect(
      screen.getByText('Revise su internet e inténtelo de nuevo.'),
    ).toBeOnTheScreen();
    expect(newButton()).not.toBeOnTheScreen();
    list(page([service('s1')]));

    await userEvent.press(retry());

    expect(await screen.findByText('Servicio s1')).toBeOnTheScreen();
  });

  it('se recupera sola al volver la red', async () => {
    jest.useFakeTimers();
    list('offline');
    await open();
    await screen.findByText('Sin conexión');

    list(page([service('s1')]));
    await act(() => jest.advanceTimersByTimeAsync(5_000));
    expect(await screen.findByText('Servicio s1')).toBeOnTheScreen();
    expect(screen.queryByText('Sin conexión')).not.toBeOnTheScreen();
  });

  it('mientras vuelve a intentar sola, el aviso no parpadea', async () => {
    jest.useFakeTimers();
    list('offline');
    await open();
    await screen.findByText('Sin conexión');
    const { calls } = list('pending');

    await act(() => jest.advanceTimersByTimeAsync(5_000));

    expect(calls).toEqual(['GET /services']);
    expect(screen.getByText('Sin conexión')).toBeOnTheScreen();
  });

  it('si el servidor falla, dice qué pasó y deja reintentar', async () => {
    list([500, {}]);
    await open();
    expect(
      await screen.findByText('No pudimos cargar sus servicios'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('El servidor no respondió. Inténtelo más tarde.'),
    ).toBeOnTheScreen();
    list(page([service('s1')]));

    await userEvent.press(retry());

    expect(await screen.findByText('Servicio s1')).toBeOnTheScreen();
  });

  it('si no carga la página siguiente, conserva la lista y reintenta', async () => {
    list(page([service('s1')], 'c2'));
    await open();
    await screen.findByText('Servicio s1');
    list([500, {}]);

    await endReached();

    expect(await screen.findByText(MORE_FAILED)).toBeOnTheScreen();
    expect(screen.getByText('Servicio s1')).toBeOnTheScreen();
    list(page([service('s2')]));

    await userEvent.press(retry());

    expect(await screen.findByText('Servicio s2')).toBeOnTheScreen();
    expect(screen.queryByText(MORE_FAILED)).not.toBeOnTheScreen();
  });

  it('la página siguiente sin red también se recupera sola', async () => {
    jest.useFakeTimers();
    list(page([service('s1')], 'c2'));
    await open();
    await screen.findByText('Servicio s1');
    list('offline');
    await endReached();
    await screen.findByText(MORE_FAILED);

    list(page([service('s2')]));
    await act(() => jest.advanceTimersByTimeAsync(5_000));

    expect(await screen.findByText('Servicio s2')).toBeOnTheScreen();
  });
});
