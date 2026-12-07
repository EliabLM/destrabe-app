import React, { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { PortalHost } from '@rn-primitives/portal';
import { useFonts } from 'expo-font';
import { authStore } from './stores/authStore';
import { RootNavigator } from './navigation/RootStack';
import { BootScreen } from './components/BootScreen';
import { loadEnv } from './lib/env';
import { FONTS } from './lib/fonts';
import { EnvErrorScreen } from './screens/EnvErrorScreen';
import './lib/useMapbox';
import '../global.css';

export default function App() {
  const hydrated = authStore((s) => s.hydrated);
  const [envState] = useState(() => loadEnv());
  // Si una fuente falla, se abre igual con la del sistema.
  const [fontsLoaded, fontsError] = useFonts(FONTS);

  useEffect(() => {
    authStore.getState().hydrate();
  }, []);

  if (!envState.ok) {
    return (
      <SafeAreaProvider>
        <EnvErrorScreen message={envState.missing} />
        <StatusBar style="auto" />
      </SafeAreaProvider>
    );
  }

  if (!hydrated || (!fontsLoaded && !fontsError)) {
    return <BootScreen />;
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
      <StatusBar style="auto" />
      <PortalHost />
    </SafeAreaProvider>
  );
}
