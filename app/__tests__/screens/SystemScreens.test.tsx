import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { RootNavigator } from '../../src/navigation/RootStack';
import { EnvErrorScreen } from '../../src/screens/EnvErrorScreen';
import { authStore } from '../../src/stores/authStore';

describe('Arranque', () => {
  it('muestra el logo mientras se valida la sesión', async () => {
    authStore.setState({
      token: 'token-1',
      user: null,
      hydrated: true,
      sessionError: null,
    });

    await render(<RootNavigator />);

    expect(screen.getByTestId('logo-destrabe')).toBeOnTheScreen();
    expect(screen.getByText('Destrabe')).toBeOnTheScreen();
    expect(screen.getByLabelText('Abriendo Destrabe')).toBeOnTheScreen();
  });
});

describe('Configuración incompleta', () => {
  it('dice qué falta y cómo seguir', async () => {
    await render(
      <EnvErrorScreen message="Falta EXPO_PUBLIC_API_URL o no es una URL válida." />,
    );

    expect(
      screen.getByRole('heading', { name: 'Configuración incompleta' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Falta EXPO_PUBLIC_API_URL o no es una URL válida. Revise el archivo .env y reinicie la app.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Solo la ve el equipo de desarrollo. No aparece en las versiones para usuarios.',
      ),
    ).toBeOnTheScreen();
  });
});
