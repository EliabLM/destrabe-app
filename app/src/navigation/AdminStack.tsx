import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { AdminRefundCaseItem } from '@destrabe/shared';
import { LogoutButton } from '../components/LogoutButton';
import AdminHomeScreen from '../screens/admin/AdminHomeScreen';
import RefundCaseScreen from '../screens/admin/RefundCaseScreen';

export type AdminStackParamList = {
  AdminHome: undefined;
  RefundCase: { refundCase: AdminRefundCaseItem };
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
      <Stack.Screen name="RefundCase" component={RefundCaseScreen} />
    </Stack.Navigator>
  );
}
