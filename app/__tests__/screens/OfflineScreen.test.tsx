import React from 'react';
import { AppState } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import OfflineScreen from '../../src/screens/OfflineScreen';
import { authStore } from '../../src/stores/authStore';
import { secureStorage } from '../../src/lib/secureStorage';
import { fakeApi, type Reply } from '../helpers/fakeApi';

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
        'No pudimos conectar con Destrabe. Su sesión sigue guardada.',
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

  const ME = {
    'GET /api/me': [
      200,
      { user: { id: 'u1', phoneNumber: '+573001112233', role: 'CLIENT' } },
    ],
    'GET /api/me/features': [200, { features: [] }],
  } satisfies Record<string, Reply>;

  describe('se recupera sola', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const wait = (ms = 5000) => act(() => jest.advanceTimersByTimeAsync(ms));

    it('entra cuando vuelve la red, sin tocar nada', async () => {
      fakeApi({ 'GET /api/me': 'offline' });
      await render(<OfflineScreen />);
      await wait();
      expect(authStore.getState().sessionError).toBe('unreachable');

      fakeApi(ME);
      await wait();

      expect(authStore.getState().user?.id).toBe('u1');
      expect(authStore.getState().sessionError).toBeNull();
    });

    it('sigue en Sin conexión mientras reintenta', async () => {
      const { calls } = fakeApi({ 'GET /api/me': 'pending' });
      await render(<OfflineScreen />);

      await wait(30_000);

      // Un intento a la vez, y sin pasar por la pantalla de carga.
      expect(calls).toEqual(['GET /api/me']);
      expect(authStore.getState().sessionError).toBe('unreachable');
      // El botón no parpadea con los intentos automáticos.
      const retry = screen.getByRole('button', { name: 'Reintentar' });
      expect(retry).toBeEnabled();
      await fireEvent.press(retry);
      expect(
        screen.getByRole('button', { name: 'Reintentando…' }),
      ).toBeDisabled();
      expect(calls).toEqual(['GET /api/me']);
    });

    it('reintenta al volver a la app', async () => {
      const listen = jest.spyOn(AppState, 'addEventListener');
      const { calls } = fakeApi({ 'GET /api/me': 'offline' });
      await render(<OfflineScreen />);

      await act(async () => listen.mock.calls.at(-1)![1]('active'));

      expect(calls).toEqual(['GET /api/me']);
    });

    it('al salir de la pantalla deja de consultar', async () => {
      const { calls } = fakeApi({ 'GET /api/me': 'offline' });
      const view = await render(<OfflineScreen />);

      await view.unmount();
      await wait(30_000);

      expect(calls).toEqual([]);
    });
  });

  it('una respuesta que llega tras cerrar sesión no la restaura', async () => {
    fakeApi(ME);

    const retry = authStore.getState().hydrate();
    await Promise.resolve();
    await authStore.getState().clearLocalSession();
    await retry;

    expect(authStore.getState().token).toBeNull();
    expect(authStore.getState().user).toBeNull();
  });
});
