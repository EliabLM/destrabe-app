import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import { OnboardingStack } from '../../src/navigation/OnboardingStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

const FAILED = /No pudimos verificar su perfil/;
const WITH_PROFILE: Reply = [200, { user: {}, operatorProfile: { id: 'p1' } }];
const WITHOUT_PROFILE: Reply = [200, { user: {}, operatorProfile: null }];

const api = (me: Reply) => fakeApi({ 'GET /api/me': me });

const open = () =>
  render(
    <NavigationContainer>
      <OnboardingStack />
    </NavigationContainer>,
  );

const retry = () =>
  userEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

describe('Tu rol, al consultar el perfil', () => {
  beforeEach(() => {
    authStore.setState({
      token: 'token-1',
      user: { id: 'u1', phone: '+573001112233', role: UserRole.OPERATOR },
      hydrated: true,
      profileReady: false,
      sessionError: null,
    });
  });

  it.each<[string, Reply, RegExp]>([
    ['sin red', 'offline', /Revise su internet/],
    ['con un 500', [500, {}], /El servidor no respondió/],
  ])('%s lo dice y no ofrece el formulario', async (_, reply, reason) => {
    api(reply);
    await open();

    expect(await screen.findByText(FAILED)).toBeVisible();
    expect(screen.getByText(reason)).toBeVisible();
    expect(screen.queryByText('Continuar')).not.toBeOnTheScreen();
  });

  it('al reintentar, un operador con perfil entra', async () => {
    api('offline');
    await open();
    await screen.findByText(FAILED);
    const { calls } = api(WITH_PROFILE);

    await retry();

    expect(calls).toEqual(['GET /api/me']);
    expect(authStore.getState().profileReady).toBe(true);
  });

  it('al reintentar, sin perfil deja continuar', async () => {
    api('offline');
    await open();
    await screen.findByText(FAILED);
    api(WITHOUT_PROFILE);

    await retry();

    expect(await screen.findByText('Continuar')).toBeVisible();
    expect(screen.queryByText(FAILED)).not.toBeOnTheScreen();
  });
});
