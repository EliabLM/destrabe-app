import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WifiOff } from 'lucide-react-native';
import { Button } from '../components/ui/button';
import { Icon } from '../components/ui/icon';
import { Text } from '../components/ui/text';
import { authStore } from '../stores/authStore';

/** Hay sesión guardada pero no se pudo validar (sin red o servidor caído). */
export default function OfflineScreen() {
  return (
    <SafeAreaView className="flex-1 justify-center bg-background px-5">
      <View className="mb-8 items-center gap-3">
        <View className="size-16 items-center justify-center rounded-full bg-neutral">
          <Icon as={WifiOff} size={24} className="text-neutral-foreground" />
        </View>
        <Text className="text-center font-heading text-h2">Sin conexión</Text>
        <Text className="text-center text-muted-foreground">
          No pudimos conectar con Destrabe. Tu sesión sigue guardada.
        </Text>
      </View>
      <Button onPress={() => void authStore.getState().hydrate()}>
        <Text>Reintentar</Text>
      </Button>
      <Button
        variant="ghost"
        className="mt-3"
        onPress={() => void authStore.getState().logout()}
      >
        <Text>Cerrar sesión</Text>
      </Button>
    </SafeAreaView>
  );
}
