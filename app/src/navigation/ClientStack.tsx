import React from 'react';
import { Button as NativeButton } from 'react-native';
import { User } from 'lucide-react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import ServicesListScreen from '../screens/client/ServicesListScreen';
import NewServiceScreen from '../screens/client/NewServiceScreen';
import ServiceDetailScreen from '../screens/client/ServiceDetailScreen';
import PaymentScreen from '../screens/client/PaymentScreen';
import AccountScreen from '../screens/AccountScreen';
import OperatorInvitationScreen from '../screens/client/OperatorInvitationScreen';
import { Button } from '../components/ui/button';
import { Icon } from '../components/ui/icon';

export type ClientStackParamList = {
  ServicesList: undefined;
  OperatorInvitation: undefined;
  Account: undefined;
  NewService: undefined;
  ServiceDetail: { serviceId: string };
  Payment: { serviceId: string; paymentId: string };
};

const Stack = createNativeStackNavigator<ClientStackParamList>();

export function ClientStack() {
  return (
    <Stack.Navigator initialRouteName="ServicesList">
      <Stack.Screen
        name="ServicesList"
        component={ServicesListScreen}
        options={({ navigation }) => ({
          title: 'Mis servicios',
          headerRight: () => (
            <>
              <Button
                variant="ghost"
                size="icon"
                accessibilityLabel="Cuenta"
                onPress={() => navigation.navigate('Account')}
              >
                <Icon as={User} />
              </Button>
              <NativeButton
                title="Ser operador"
                onPress={() => navigation.navigate('OperatorInvitation')}
              />
            </>
          ),
        })}
      />
      <Stack.Screen
        name="Account"
        component={AccountScreen}
        options={{ title: 'Cuenta' }}
      />
      <Stack.Screen
        name="OperatorInvitation"
        component={OperatorInvitationScreen}
        options={{ title: 'Invitación de operador' }}
      />
      <Stack.Screen
        name="NewService"
        component={NewServiceScreen}
        options={{ title: 'Nuevo servicio' }}
      />
      <Stack.Screen
        name="ServiceDetail"
        component={ServiceDetailScreen}
        options={{ title: 'Detalle del servicio' }}
      />
      <Stack.Screen
        name="Payment"
        component={PaymentScreen}
        options={{ title: 'Pago' }}
      />
    </Stack.Navigator>
  );
}
