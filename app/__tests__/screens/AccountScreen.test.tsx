import React from 'react';
import { Linking } from 'react-native';
import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import AccountScreen from '../../src/screens/AccountScreen';
import { authStore } from '../../src/stores/authStore';
import { secureStorage } from '../../src/lib/secureStorage';
import { fakeApi } from '../helpers/fakeApi';

async function open(role: UserRole = UserRole.CLIENT) {
  authStore.setState({
    token: 'token-1',
    user: { id: 'u1', phone: '+573004821937', role },
    hydrated: true,
    profileReady: true,
  });
  await secureStorage.setToken('token-1');
  await render(
    <NavigationContainer>
      <AccountScreen />
    </NavigationContainer>,
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => userEvent.press(button(name));

async function confirmDelete() {
  await press('Eliminar mi cuenta');
  await userEvent.press(
    screen.getAllByRole('button', { name: 'Eliminar mi cuenta' }).at(-1)!,
  );
}

describe('Cuenta', () => {
  it('muestra los datos del cliente sin consultar nada', async () => {
    const { calls } = fakeApi({});
    await open();

    expect(screen.getByText('+57 300 482 1937')).toBeOnTheScreen();
    expect(screen.getByText('Cliente')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Borra sus datos personales. Los servicios y pagos se conservan sin sus datos.',
      ),
    ).toBeOnTheScreen();
    expect(calls).toEqual([]);
  });

  it('muestra el vehículo y la placa del operador', async () => {
    fakeApi({
      'GET /api/me': [
        200,
        {
          operatorProfile: {
            truckType: 'Grúa de plataforma',
            licensePlate: 'TKM482',
          },
        },
      ],
    });
    await open(UserRole.OPERATOR);

    expect(
      await screen.findByText('Operador · Grúa de plataforma · TKM482'),
    ).toBeOnTheScreen();
  });

  it('si no carga el vehículo, dice solo «Operador»', async () => {
    const { calls } = fakeApi({ 'GET /api/me': 'offline' });
    await open(UserRole.OPERATOR);

    await waitFor(() => expect(calls).toContain('GET /api/me'));
    expect(screen.getByText('Operador')).toBeOnTheScreen();
  });

  it.each([
    ['Términos de uso', '/legal/terminos'],
    ['Aviso de privacidad', '/legal/privacidad'],
  ])('abre %s', async (name, path) => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await open();

    await press(name);

    expect(openURL).toHaveBeenLastCalledWith(expect.stringContaining(path));
  });

  it('cierra la sesión solo tras confirmar', async () => {
    const { calls } = fakeApi({ 'POST /api/auth/sign-out': [200, {}] });
    await open();

    await press('Cerrar sesión');
    expect(screen.getByText('¿Cerrar sesión?')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Para volver a entrar le pediremos un código nuevo por SMS.',
      ),
    ).toBeOnTheScreen();
    await press('Cancelar');
    expect(screen.queryByText('¿Cerrar sesión?')).not.toBeOnTheScreen();
    expect(calls).toEqual([]);

    await press('Cerrar sesión');
    await userEvent.press(
      screen.getAllByRole('button', { name: 'Cerrar sesión' }).at(-1)!,
    );

    await waitFor(() => expect(authStore.getState().token).toBeNull());
    expect(calls).toEqual(['POST /api/auth/sign-out']);
  });
});

describe('Eliminar la cuenta', () => {
  it('explica qué se pierde y se puede cancelar', async () => {
    const { calls } = fakeApi({});
    await open();

    await press('Eliminar mi cuenta');

    expect(screen.getByText('¿Eliminar su cuenta?')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Se borran su teléfono, su nombre y sus ubicaciones, y se cierra su sesión. Los servicios y pagos se conservan sin sus datos. No se puede deshacer.',
      ),
    ).toBeOnTheScreen();
    await press('Cancelar');
    expect(screen.queryByText('¿Eliminar su cuenta?')).not.toBeOnTheScreen();
    expect(calls).toEqual([]);
  });

  it('mientras elimina no se puede repetir ni cerrar sesión', async () => {
    const { calls } = fakeApi({ 'DELETE /api/me': 'pending' });
    await open();

    await confirmDelete();

    expect(button('Eliminando cuenta…')).toBeDisabled();
    expect(button('Cerrar sesión')).toBeDisabled();
    expect(calls).toEqual(['DELETE /api/me']);
  });

  it('al eliminarla, borra la sesión del teléfono', async () => {
    fakeApi({ 'DELETE /api/me': [204] });
    await open();

    await confirmDelete();

    await waitFor(() => expect(authStore.getState().token).toBeNull());
    expect(await secureStorage.getToken()).toBeNull();
  });

  it('con un servicio activo explica por qué no puede', async () => {
    fakeApi({ 'DELETE /api/me': [409, { code: 'ACTIVE_SERVICE' }] });
    await open();

    await confirmDelete();

    expect(
      await screen.findByText('Todavía no puede eliminar su cuenta'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Tiene un servicio activo o por confirmar. Termínelo o cancélelo antes de eliminar su cuenta.',
      ),
    ).toBeOnTheScreen();
    await press('Entendido');
    expect(
      screen.queryByText('Todavía no puede eliminar su cuenta'),
    ).not.toBeOnTheScreen();
    expect(authStore.getState().token).toBe('token-1');
    expect(button('Eliminar mi cuenta')).toBeEnabled();
  });

  it('con una devolución pendiente dice cuánto se le debe (#249)', async () => {
    fakeApi({
      'DELETE /api/me': [409, { code: 'PENDING_REFUND', amount: 9500 }],
    });
    await open();

    await confirmDelete();

    expect(
      await screen.findByText('Todavía no puede eliminar su cuenta'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Tiene una devolución pendiente de $9.500. Podrá eliminar su cuenta cuando se la hayamos devuelto.',
      ),
    ).toBeOnTheScreen();
    expect(button('Ver mis devoluciones')).toBeOnTheScreen();
  });

  it('sin el valor de la devolución explica igual por qué no puede (#246)', async () => {
    fakeApi({ 'DELETE /api/me': [409, { code: 'PENDING_REFUND' }] });
    await open();

    await confirmDelete();

    expect(
      await screen.findByText('Todavía no puede eliminar su cuenta'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Tiene una devolución pendiente. Podrá eliminar su cuenta cuando se la hayamos devuelto.',
      ),
    ).toBeOnTheScreen();
    await press('Entendido');
    expect(authStore.getState().token).toBe('token-1');
    expect(button('Eliminar mi cuenta')).toBeEnabled();
  });

  it.each([
    [
      'offline' as const,
      'No pudimos eliminar la cuenta. Revise su internet e inténtelo de nuevo.',
    ],
    [
      [500] as [number],
      'No pudimos eliminar la cuenta. Inténtelo de nuevo en unos minutos.',
    ],
  ])('si falla (%s) avisa y deja reintentar', async (reply, message) => {
    fakeApi({ 'DELETE /api/me': reply });
    await open();

    await confirmDelete();
    expect(await screen.findByText(message)).toBeOnTheScreen();

    const { calls } = fakeApi({ 'DELETE /api/me': [204] });
    await press('Reintentar');
    expect(screen.getByText('¿Eliminar su cuenta?')).toBeOnTheScreen();
    expect(calls).toEqual([]);
    await userEvent.press(
      screen.getAllByRole('button', { name: 'Eliminar mi cuenta' }).at(-1)!,
    );

    await waitFor(() => expect(authStore.getState().token).toBeNull());
  });
});
