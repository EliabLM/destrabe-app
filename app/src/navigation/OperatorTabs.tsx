import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { List, Power, Truck, User } from 'lucide-react-native';
import { TabBar } from '../components/TabBar';
import AvailableToggleScreen from '../screens/operator/AvailableToggleScreen';
import NearbyServicesScreen from '../screens/operator/NearbyServicesScreen';
import ActiveServiceScreen from '../screens/operator/ActiveServiceScreen';
import {
  OperatorAccountStack,
  type OperatorAccountStackParamList,
} from './OperatorAccountStack';

export type OperatorTabParamList = {
  Disponible: undefined;
  Cercanos: { withdrawn?: boolean } | undefined;
  Activo: undefined;
  Cuenta: NavigatorScreenParams<OperatorAccountStackParamList> | undefined;
};

const ICONS = {
  Disponible: Power,
  Cercanos: List,
  Activo: Truck,
  Cuenta: User,
};

const Tab = createBottomTabNavigator<OperatorTabParamList>();

export function OperatorTabs() {
  return (
    <Tab.Navigator tabBar={(props) => <TabBar {...props} icons={ICONS} />}>
      <Tab.Screen
        name="Disponible"
        component={AvailableToggleScreen}
        options={{ title: 'Disponibilidad' }}
      />
      <Tab.Screen
        name="Cercanos"
        component={NearbyServicesScreen}
        options={{ title: 'Servicios cercanos' }}
      />
      <Tab.Screen
        name="Activo"
        component={ActiveServiceScreen}
        options={{ title: 'Servicio activo' }}
      />
      <Tab.Screen
        name="Cuenta"
        component={OperatorAccountStack}
        options={{ headerShown: false }}
      />
    </Tab.Navigator>
  );
}
