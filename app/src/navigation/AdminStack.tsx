import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LogoutButton } from '../components/LogoutButton';
import AdminHomeScreen from '../screens/admin/AdminHomeScreen';

export type AdminStackParamList = {
  AdminHome: undefined;
};

const Stack = createNativeStackNavigator<AdminStackParamList>();

export function AdminStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="AdminHome"
        component={AdminHomeScreen}
        options={{
          title: 'Administración',
          headerRight: () => <LogoutButton />,
        }}
      />
    </Stack.Navigator>
  );
}
