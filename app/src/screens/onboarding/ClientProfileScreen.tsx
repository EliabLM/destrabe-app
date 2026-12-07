import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CircleCheck } from 'lucide-react-native';
import { Button } from '../../components/ui/button';
import { Icon } from '../../components/ui/icon';
import { Text } from '../../components/ui/text';
import { displayMobile } from '../../lib/phone';
import { secureStorage } from '../../lib/secureStorage';
import { authStore } from '../../stores/authStore';

/**
 * Bienvenida del cliente nuevo. Su perfil lo crea el backend al pedir el
 * primer servicio.
 */
export default function ClientProfileScreen() {
  const user = authStore((s) => s.user);

  const handleContinue = async () => {
    // Si no se puede guardar la marca, entra igual.
    if (user) await secureStorage.setWelcomed(user.id).catch(() => {});
    authStore.setState({ profileReady: true });
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 justify-center gap-4 px-6">
        <View className="size-[88px] items-center justify-center rounded-full bg-success">
          <Icon
            as={CircleCheck}
            size={40}
            className="text-success-foreground"
          />
        </View>
        <Text role="heading" className="font-heading text-h1">
          Bienvenido a Destrabe
        </Text>
        {user && (
          <Text className="text-neutral-foreground">
            {`Entró como cliente con el número ${displayMobile(user.phone)}.`}
          </Text>
        )}
        <Text className="text-muted-foreground">
          Su perfil se crea solo cuando pida su primer servicio.
        </Text>
      </View>
      <View className="px-5 py-4">
        <Button size="lg" onPress={handleContinue}>
          <Text>Ir al inicio</Text>
        </Button>
      </View>
    </SafeAreaView>
  );
}
