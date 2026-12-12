import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import { RootNavigator } from '../../src/navigation/RootStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi } from '../helpers/fakeApi';

async function openAsOperator(profileReady: boolean) {
  authStore.setState({
    token: 'token-1',
    user: { id: 'u1', phone: '+573001112233', role: UserRole.OPERATOR },
    hydrated: true,
    profileReady,
    sessionError: null,
  });
  await render(
    <NavigationContainer>
      <RootNavigator />
    </NavigationContainer>,
  );
}

describe('navegación del alta de operador', () => {
  it('mantiene onboarding tras reinicio mientras falta perfil operador', async () => {
    fakeApi({ 'GET /api/me': [200, { operatorProfile: null }] });

    await openAsOperator(false);

    expect(await screen.findByText('Continuar')).toBeOnTheScreen();
    expect(screen.queryByRole('tab')).not.toBeOnTheScreen();
  });

  it('abre las pestañas del operador cuando ya existe perfil operador', async () => {
    fakeApi({
      'GET /api/me': [200, { operatorProfile: { available: false } }],
    });

    await openAsOperator(true);

    expect(screen.getByRole('tab', { name: 'Disponible' })).toBeSelected();
    expect(await screen.findByText('No disponible')).toBeVisible();
    expect(screen.queryByText('Continuar')).not.toBeOnTheScreen();
  });
});
