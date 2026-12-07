import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import RolePickerScreen from '../screens/onboarding/RolePickerScreen';
import ClientProfileScreen from '../screens/onboarding/ClientProfileScreen';
import OperatorProfileScreen from '../screens/onboarding/OperatorProfileScreen';
import { authStore } from '../stores/authStore';

export type OnboardingStackParamList = {
  RolePicker: undefined;
  ClientProfile: undefined;
  OperatorProfile: undefined;
};

const Stack = createNativeStackNavigator<OnboardingStackParamList>();

export function OnboardingStack() {
  // El cliente solo llega aquí para ver la bienvenida.
  const isClient = authStore((s) => s.user?.role === 'CLIENT');
  return (
    <Stack.Navigator
      initialRouteName={isClient ? 'ClientProfile' : 'RolePicker'}
    >
      <Stack.Screen
        name="RolePicker"
        component={RolePickerScreen}
        options={{ title: 'Tu rol' }}
      />
      <Stack.Screen
        name="ClientProfile"
        component={ClientProfileScreen}
        options={{ title: 'Bienvenida', headerShown: false }}
      />
      <Stack.Screen
        name="OperatorProfile"
        component={OperatorProfileScreen}
        options={{ title: 'Perfil de operador' }}
      />
    </Stack.Navigator>
  );
}
