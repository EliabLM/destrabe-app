import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RefreshCw, WifiOff } from 'lucide-react-native';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { Icon } from '../components/ui/icon';
import { Text } from '../components/ui/text';
import { authStore } from '../stores/authStore';

const RETRY_MS = 5000;

/** Hay sesión guardada pero no se pudo validar (sin red o servidor caído). */
export default function OfflineScreen() {
  const [retrying, setRetrying] = useState(false);
  const inFlight = useRef<Promise<void> | null>(null);

  /** Un intento a la vez: quien llega con uno en camino espera ese. */
  const attempt = useCallback(() => {
    inFlight.current ??= authStore
      .getState()
      .hydrate()
      .finally(() => {
        inFlight.current = null;
      });
    return inFlight.current;
  }, []);

  // Se recupera sola: cada pocos segundos y al volver a la app.
  useEffect(() => {
    const timer = setInterval(() => void attempt(), RETRY_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void attempt();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [attempt]);

  const retry = () => {
    setRetrying(true);
    void attempt().finally(() => setRetrying(false));
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <EmptyState
        icon={WifiOff}
        tone="danger"
        title="Sin conexión"
        description="No pudimos conectar con Destrabe. Su sesión sigue guardada."
      />
      <View className="gap-2 p-4">
        <Button variant="asfalto" size="lg" loading={retrying} onPress={retry}>
          {!retrying && <Icon as={RefreshCw} className="text-card" />}
          <Text>{retrying ? 'Reintentando…' : 'Reintentar'}</Text>
        </Button>
        <Button
          variant="ghost"
          onPress={() => void authStore.getState().logout()}
        >
          <Text>Cerrar sesión</Text>
        </Button>
      </View>
    </SafeAreaView>
  );
}
