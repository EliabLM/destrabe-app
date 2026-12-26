import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AccountScreen from '../screens/AccountScreen';
import RefundsScreen from '../screens/RefundsScreen';

export type OperatorAccountStackParamList = {
  Account: undefined;
  Refunds: undefined;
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
    </Stack.Navigator>
  );
}
