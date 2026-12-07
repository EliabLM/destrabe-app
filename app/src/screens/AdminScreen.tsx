import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LogOut, Monitor } from 'lucide-react-native';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { Icon } from '../components/ui/icon';
import { Text } from '../components/ui/text';
import { authStore } from '../stores/authStore';

/** El rol ADMIN no usa la app móvil. */
export default function AdminScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background">
      <EmptyState
        icon={Monitor}
        tone="info"
        title="Use el panel de administración"
        description="Las cuentas de administrador no usan la app móvil."
      />
      <View className="p-4">
        <Button
          variant="outline"
          size="lg"
          onPress={() => void authStore.getState().logout()}
        >
          <Icon as={LogOut} />
          <Text>Cerrar sesión</Text>
        </Button>
      </View>
    </SafeAreaView>
  );
}
