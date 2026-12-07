import React from 'react';
import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { RootNavigator } from '../../src/navigation/RootStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi } from '../helpers/fakeApi';

const WELCOME = 'Bienvenido a Destrabe';

/** Entra con el código como una persona y deja la app donde quede. */
async function signIn(id: string, me: { role?: string; profile?: boolean }) {
  fakeApi({
    'POST /api/auth/phone-number/send-otp': [200, {}],
    'POST /api/auth/phone-number/verify': [
      200,
      {},
      { 'set-auth-token': 'token-1' },
    ],
    'GET /api/me': [
      200,
      {
        user: { id, phoneNumber: '+573004821937', role: me.role ?? 'CLIENT' },
        clientProfile: me.profile ? { id: 'cl1', userId: id } : null,
        operatorProfile:
          me.role === 'OPERATOR' ? { id: 'op1', userId: id } : null,
      },
    ],
    'GET /api/me/features': [200, { features: [] }],
    'GET /services': [200, { items: [], nextCursor: null }],
  });
  const view = await render(
    <NavigationContainer>
      <RootNavigator />
    </NavigationContainer>,
  );
  await userEvent.type(
    screen.getByLabelText('Número de celular'),
    '3004821937',
  );
  await userEvent.press(screen.getByRole('checkbox'));
  await userEvent.press(screen.getByRole('button', { name: 'Enviar código' }));
  await userEvent.type(
    await screen.findByLabelText('Código de verificación'),
    '482913',
  );
  await userEvent.press(screen.getByRole('button', { name: 'Verificar' }));
  return view;
}

const signedIn = () => authStore.getState().profileReady;

describe('Bienvenida', () => {
  beforeEach(() => {
    authStore.setState({
      token: null,
      user: null,
      hydrated: true,
      profileReady: false,
    });
  });

  it('el cliente nuevo la ve y «Ir al inicio» lo lleva a sus servicios', async () => {
    await signIn('nuevo', {});

    expect(await screen.findByText(WELCOME)).toBeOnTheScreen();
    expect(
      screen.getByText('Entró como cliente con el número +57 300 482 1937.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Su perfil se crea solo cuando pida su primer servicio.',
      ),
    ).toBeOnTheScreen();

    await userEvent.press(screen.getByRole('button', { name: 'Ir al inicio' }));

    expect(screen.queryByText(WELCOME)).not.toBeOnTheScreen();
    expect(signedIn()).toBe(true);
  });

  it('no la repite en ese teléfono, aunque cierre sesión', async () => {
    const view = await signIn('repetido', {});
    await userEvent.press(
      await screen.findByRole('button', { name: 'Ir al inicio' }),
    );
    await view.unmount();
    await authStore.getState().clearLocalSession();

    await signIn('repetido', {});

    await waitFor(() => expect(signedIn()).toBe(true));
    expect(screen.queryByText(WELCOME)).not.toBeOnTheScreen();
  });

  it('el cliente que ya pidió servicios entra directo', async () => {
    await signIn('con-perfil', { profile: true });

    await waitFor(() => expect(signedIn()).toBe(true));
    expect(screen.queryByText(WELCOME)).not.toBeOnTheScreen();
  });

  it('el operador no la ve', async () => {
    await signIn('operador', { role: 'OPERATOR' });

    await waitFor(() => expect(signedIn()).toBe(true));
    expect(screen.queryByText(WELCOME)).not.toBeOnTheScreen();
  });
});
