import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Settings } from 'lucide-react-native';
import { Alert } from '../components/ui/alert';
import { EmptyState } from '../components/ui/empty-state';

type Props = { message: string };

export function EnvErrorScreen({ message }: Props) {
  return (
    <SafeAreaView className="flex-1 bg-background">
      <EmptyState
        icon={Settings}
        tone="warning"
        title="Configuración incompleta"
        description={`${message} Revise el archivo .env y reinicie la app.`}
      />
      {__DEV__ && (
        <View className="p-4">
          <Alert variant="neutral">
            Solo la ve el equipo de desarrollo. No aparece en las versiones para
            usuarios.
          </Alert>
        </View>
      )}
    </SafeAreaView>
  );
}
