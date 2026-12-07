import React from 'react';
import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import OfflineScreen from '../../src/screens/OfflineScreen';
import { authStore } from '../../src/stores/authStore';
import { secureStorage } from '../../src/lib/secureStorage';
import { fakeApi } from '../helpers/fakeApi';

describe('Sin conexión', () => {
  beforeEach(async () => {
    await secureStorage.setToken('token-1');
    authStore.setState({
      token: 'token-1',
      user: null,
      hydrated: true,
      sessionError: 'unreachable',
    });
  });

  it('explica que la sesión sigue guardada y ofrece dos salidas', async () => {
    await render(<OfflineScreen />);

    expect(screen.getByText('Sin conexión')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'No pudimos conectar con Destrabe. Tu sesión sigue guardada.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeEnabled();
  });

  it('«Reintentar» recupera la sesión cuando la API responde', async () => {
    const { calls } = fakeApi({
      'GET /api/me': [
        200,
        { user: { id: 'u1', phoneNumber: '+573001112233', role: 'CLIENT' } },
      ],
      'GET /api/me/features': [200, { features: [] }],
    });
    await render(<OfflineScreen />);

    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(authStore.getState().user?.id).toBe('u1'));
    expect(authStore.getState().sessionError).toBeNull();
    expect(calls).toContain('GET /api/me');
  });

  it('«Cerrar sesión» la cierra en el servidor y en el teléfono', async () => {
    const { calls } = fakeApi({ 'POST /api/auth/sign-out': [200, {}] });
    await render(<OfflineScreen />);

    await userEvent.press(
      screen.getByRole('button', { name: 'Cerrar sesión' }),
    );

    await waitFor(() => expect(authStore.getState().token).toBeNull());
    expect(calls).toEqual(['POST /api/auth/sign-out']);
    expect(await secureStorage.getToken()).toBeNull();
  });
});
