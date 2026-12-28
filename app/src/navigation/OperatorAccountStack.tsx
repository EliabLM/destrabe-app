import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AccountScreen from '../screens/AccountScreen';
import RefundsScreen from '../screens/RefundsScreen';
import VehicleTypesScreen from '../screens/operator/VehicleTypesScreen';
import OperatorPhotoScreen from '../screens/operator/OperatorPhotoScreen';

export type OperatorAccountStackParamList = {
  Account: undefined;
  Refunds: undefined;
  VehicleTypes: undefined;
  OperatorPhoto: undefined;
};

const Stack = createNativeStackNavigator<OperatorAccountStackParamList>();

export function OperatorAccountStack() {
  return (
    <Stack.Navigator initialRouteName="Account">
      <Stack.Screen
        name="Account"
        component={AccountScreen}
        options={{ title: 'Cuenta' }}
      />
      <Stack.Screen
        name="Refunds"
        component={RefundsScreen}
        options={{ title: 'Mis devoluciones' }}
      />
      <Stack.Screen
        name="VehicleTypes"
        component={VehicleTypesScreen}
        options={{ title: 'Vehículos que carga' }}
      />
      <Stack.Screen
        name="OperatorPhoto"
        component={OperatorPhotoScreen}
        options={{ title: 'Foto de la grúa' }}
      />
    </Stack.Navigator>
  );
}
