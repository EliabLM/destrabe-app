import React from 'react';
import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { UserRole } from '@destrabe/shared';
import { RootNavigator } from '../../src/navigation/RootStack';
import AdminScreen from '../../src/screens/AdminScreen';
import { EnvErrorScreen } from '../../src/screens/EnvErrorScreen';
import { authStore } from '../../src/stores/authStore';
import { fakeApi } from '../helpers/fakeApi';

describe('Arranque', () => {
  it('muestra el logo mientras se valida la sesión', async () => {
    authStore.setState({
      token: 'token-1',
      user: null,
      hydrated: true,
      sessionError: null,
    });

    await render(<RootNavigator />);

    expect(screen.getByTestId('marca-destrabe')).toBeOnTheScreen();
    expect(screen.getByText('Destrabe')).toBeOnTheScreen();
    expect(screen.getByLabelText('Abriendo Destrabe')).toBeOnTheScreen();
  });
});

describe('Cuenta de administrador', () => {
  it('lo manda al panel y deja cerrar sesión', async () => {
    authStore.setState({
      token: 'token-1',
      user: { id: 'u1', phone: '+573001112233', role: UserRole.ADMIN },
      hydrated: true,
    });
    fakeApi({ 'POST /api/auth/sign-out': [200, {}] });
    await render(<AdminScreen />);

    expect(
      screen.getByRole('heading', { name: 'Use el panel de administración' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Las cuentas de administrador no usan la app móvil.'),
    ).toBeOnTheScreen();
    await userEvent.press(
      screen.getByRole('button', { name: 'Cerrar sesión' }),
    );

    await waitFor(() => expect(authStore.getState().token).toBeNull());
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
