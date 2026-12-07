import { describe, expect, it, vi } from 'vitest';
import { type ReactElement } from 'react';
import { UserRole } from '@destrabe/shared';

const navigationState = vi.hoisted(() => ({
  token: 'session' as string | null,
  user: { id: 'u1', phone: '+56912345678', role: 'OPERATOR' } as object | null,
  profileReady: false,
  hydrated: true,
}));
vi.mock('../../app/src/stores/authStore', () => ({
  authStore: (select: (state: typeof navigationState) => unknown) =>
    select(navigationState),
}));
vi.mock('react-native', () => ({
  View: () => null,
  ActivityIndicator: () => null,
  StyleSheet: { create: (styles: object) => styles },
}));
vi.mock('../../app/src/screens/OfflineScreen', () => ({
  default: () => null,
}));
vi.mock('../../app/src/screens/AdminScreen', () => ({
  default: () => null,
}));
vi.mock('../../app/src/navigation/ClientStack', () => ({
  ClientStack: () => null,
}));
vi.mock('../../app/src/navigation/AuthStack', () => ({
  AuthStack: () => null,
}));
vi.mock('../../app/src/navigation/OnboardingStack', () => ({
  OnboardingStack: () => null,
}));
vi.mock('../../app/src/navigation/OperatorTabs', () => ({
  OperatorTabs: () => null,
}));

// Los navegadores JSX pertenecen a app; Vitest los transforma, mientras backend/tsconfig no habilita JSX.
// @ts-expect-error TS6142: import de módulo JSX desde el runner de pruebas backend.
import { RootNavigator } from '../../app/src/navigation/RootStack';
// @ts-expect-error TS6142: import de módulo JSX desde el runner de pruebas backend.
import { OnboardingStack } from '../../app/src/navigation/OnboardingStack';
// @ts-expect-error TS6142: import de módulo JSX desde el runner de pruebas backend.
import { OperatorTabs } from '../../app/src/navigation/OperatorTabs';

function rootForOperator(profileReady: boolean) {
  navigationState.token = 'session';
  navigationState.user = {
    id: 'u1',
    phone: '+56912345678',
    role: UserRole.OPERATOR,
  };
  navigationState.profileReady = profileReady;
  navigationState.hydrated = true;
  return RootNavigator() as ReactElement;
}

describe('navegación del alta de operador', () => {
  it('mantiene onboarding tras reinicio mientras falta perfil operador', () => {
    expect(rootForOperator(false).type).toBe(OnboardingStack);
  });

  it('abre las pestañas del operador cuando ya existe perfil operador', () => {
    expect(rootForOperator(true).type).toBe(OperatorTabs);
  });
});
