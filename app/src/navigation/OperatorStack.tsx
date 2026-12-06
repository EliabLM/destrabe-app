import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Button } from 'react-native';
import AccountScreen from '../screens/AccountScreen';
import AvailableToggleScreen from '../screens/operator/AvailableToggleScreen';
import NearbyServicesScreen from '../screens/operator/NearbyServicesScreen';
import ActiveServiceScreen from '../screens/operator/ActiveServiceScreen';

export type OperatorStackParamList = {
  AvailableToggle: undefined;
  NearbyServices: undefined;
  Account: undefined;
  ActiveService: { serviceId: string } | undefined;
};

const Stack = createNativeStackNavigator<OperatorStackParamList>();

export function OperatorStack() {
  return (
    <Stack.Navigator initialRouteName="AvailableToggle">
      <Stack.Screen
        name="AvailableToggle"
        component={AvailableToggleScreen}
        options={({ navigation }) => ({
          title: 'Disponible',
          headerRight: () => (
            <Button
              title="Cuenta"
              onPress={() => navigation.navigate('Account')}
            />
          ),
        })}
      />
      <Stack.Screen
        name="Account"
        component={AccountScreen}
        options={{ title: 'Cuenta' }}
      />
      <Stack.Screen
        name="NearbyServices"
        component={NearbyServicesScreen}
        options={{ title: 'Cercanos' }}
      />
      <Stack.Screen
        name="ActiveService"
        component={ActiveServiceScreen}
        options={{ title: 'Activo' }}
      />
    </Stack.Navigator>
  );
}
