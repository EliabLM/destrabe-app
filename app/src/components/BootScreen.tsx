// Pantalla de arranque del Design, con el logo provisional.
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Truck } from 'lucide-react-native';
import { Icon } from './ui/icon';
import { Text } from './ui/text';

export function BootScreen() {
  return (
    <View className="flex-1 items-center justify-center gap-7 bg-asfalto">
      <StatusBar style="light" />
      <View className="flex-row items-center gap-3">
        <View className="size-12 items-center justify-center rounded-md bg-primary">
          <Icon as={Truck} size={28} className="text-primary-foreground" />
        </View>
        <Text className="font-heading text-h1 text-card">Destrabe</Text>
      </View>
      <ActivityIndicator
        size="large"
        accessibilityLabel="Abriendo Destrabe"
        className="text-card"
      />
    </View>
  );
}
