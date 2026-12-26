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
import { RootNavigator } from '../../src/navigation/RootStack';
import { authStore } from '../../src/stores/authStore';
import { featuresStore } from '../../src/stores/featuresStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: async () => ({ granted: false }),
}));

function signIn(role: UserRole) {
  authStore.setState({
    token: 'token-1',
    user: { id: 'u1', phone: '+573001112233', role },
    hydrated: true,
    profileReady: true,
    sessionError: null,
  });
}

const app = () => (
  <NavigationContainer>
    <RootNavigator />
  </NavigationContainer>
);

const tab = (name: string) => screen.getByRole('tab', { name });

const ME = {
  'GET /api/me': [200, { operatorProfile: { available: false } }],
} satisfies Record<string, Reply>;

describe('Navegación del operador', () => {
  beforeEach(() => {
    signIn(UserRole.OPERATOR);
    featuresStore.setState({ features: ['serviciosOperador'] });
  });

  it('muestra las 4 pestañas en orden y abre en Disponible', async () => {
    fakeApi(ME);
    await render(app());

    expect(
      screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel),
    ).toEqual(['Disponible', 'Cercanos', 'Activo', 'Cuenta']);
    expect(tab('Disponible')).toBeSelected();
    expect(tab('Cercanos')).not.toBeSelected();
    expect(await screen.findByText('No disponible')).toBeVisible();
  });

  it('cada pestaña abre su pantalla', async () => {
    fakeApi({
      ...ME,
      'GET /api/operator/services': [200, { items: [], nextCursor: null }],
    });
    const user = userEvent.setup();
    await render(app());

    await user.press(tab('Cercanos'));
    expect(tab('Cercanos')).toBeSelected();
    expect(
      screen.getByRole('heading', { name: 'Servicios cercanos' }),
    ).toBeVisible();
    expect(await screen.findByText('Elija un punto en el mapa')).toBeVisible();

    await user.press(tab('Activo'));
    expect(
      screen.getByRole('heading', { name: 'Servicio activo' }),
    ).toBeVisible();
    expect(
      await screen.findByText('No tiene un servicio activo'),
    ).toBeVisible();

    await user.press(tab('Cuenta'));
    expect(await screen.findByText('Eliminar mi cuenta')).toBeVisible();
    expect(screen.queryByText('Ser operador')).not.toBeOnTheScreen();
    expect(tab('Cuenta')).toBeSelected();

    await user.press(tab('Disponible'));
    expect(
      screen.getByRole('heading', { name: 'Disponibilidad' }),
    ).toBeVisible();
    expect(screen.getByText('No disponible')).toBeVisible();
  });

  it('quien fue cliente abre sus devoluciones desde Cuenta (#249)', async () => {
    fakeApi({
      ...ME,
      'GET /api/me/refund-cases': [200, { items: [], nextCursor: null }],
    });
    const user = userEvent.setup();
    await render(app());
    await user.press(tab('Cuenta'));

    await user.press(
      await screen.findByRole('button', { name: 'Mis devoluciones' }),
    );

    expect(await screen.findByText('No tiene devoluciones')).toBeVisible();
    expect(tab('Cuenta')).toBeSelected();
  });

  it('al volver a Disponible, sigue disponible', async () => {
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.prueba';
    fakeApi({
      ...ME,
      'PATCH /api/operator/location': [200, {}],
      'GET /api/operator/services': [200, { items: [], nextCursor: null }],
    });
    const user = userEvent.setup();
    await render(app());
    await fireEvent(await screen.findByTestId('mapbox-map'), 'press', {
      geometry: { type: 'Point', coordinates: [-75.5, 10.4] },
    });
    await user.press(screen.getByRole('switch'));
    expect(
      await screen.findByText('Puede ver y cotizar servicios cercanos.'),
    ).toBeVisible();

    await user.press(tab('Activo'));
    await user.press(tab('Disponible'));

    expect(screen.getByRole('switch')).toBeChecked();
  });

  it('Cercanos solo consulta mientras está a la vista', async () => {
    jest.useFakeTimers();
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.prueba';
    const { calls } = fakeApi({ ...ME, 'GET /services/nearby': [200, []] });
    const searches = () =>
      calls.filter((c) => c === 'GET /services/nearby').length;
    const wait = () => act(() => jest.advanceTimersByTimeAsync(30_000));
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await render(app());
    await user.press(tab('Cercanos'));
    await fireEvent(await screen.findByTestId('mapbox-map'), 'press', {
      geometry: { type: 'Point', coordinates: [-75.5, 10.4] },
    });
    await wait();
    expect(searches()).toBeGreaterThan(1);

    await user.press(tab('Cuenta'));
    const seen = searches();
    await wait();
    expect(searches()).toBe(seen);

    await user.press(tab('Cercanos'));
    expect(searches()).toBe(seen + 1);
    jest.useRealTimers();
  });
});

describe('Navegación del cliente', () => {
  beforeEach(() => {
    signIn(UserRole.CLIENT);
    fakeApi({ 'GET /services': [200, { items: [], nextCursor: null }] });
  });

  it('no tiene pestañas', async () => {
    await render(app());

    expect(await screen.findByText('Aún no tiene servicios')).toBeOnTheScreen();
    expect(screen.queryByRole('tab')).not.toBeOnTheScreen();
  });

  it('abre Cuenta desde el icono del encabezado', async () => {
    const user = userEvent.setup();
    await render(app());

    const icon = await screen.findByRole('button', { name: 'Cuenta' });
    expect(screen.queryByText('Cuenta')).not.toBeOnTheScreen();
    await user.press(icon);

    expect(await screen.findByText('Eliminar mi cuenta')).toBeOnTheScreen();
  });

  it('con una devolución pendiente, el aviso lleva a Mis devoluciones (#249)', async () => {
    fakeApi({
      'GET /services': [200, { items: [], nextCursor: null }],
      'DELETE /api/me': [409, { code: 'PENDING_REFUND', amount: 9500 }],
      'GET /api/me/refund-cases': [200, { items: [], nextCursor: null }],
    });
    const user = userEvent.setup();
    await render(app());
    await user.press(await screen.findByRole('button', { name: 'Cuenta' }));
    await user.press(
      await screen.findByRole('button', { name: 'Eliminar mi cuenta' }),
    );
    await user.press(
      screen.getAllByRole('button', { name: 'Eliminar mi cuenta' }).at(-1)!,
    );

    await user.press(
      await screen.findByRole('button', { name: 'Ver mis devoluciones' }),
    );

    expect(await screen.findByText('No tiene devoluciones')).toBeOnTheScreen();
  });

  it('«Ser operador» está dentro de Cuenta y no en el encabezado', async () => {
    const user = userEvent.setup();
    await render(app());

    const icon = await screen.findByRole('button', { name: 'Cuenta' });
    expect(screen.queryByText('Ser operador')).not.toBeOnTheScreen();
    await user.press(icon);
    await user.press(
      await screen.findByRole('button', { name: 'Ser operador' }),
    );

    expect(
      await screen.findByLabelText('Código de invitación'),
    ).toBeOnTheScreen();
  });
});
