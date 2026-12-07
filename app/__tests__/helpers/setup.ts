import { configure } from '@testing-library/react-native';

// Dobles de los módulos nativos que no existen en Jest.
jest.mock('expo-secure-store', () => {
  const values = new Map<string, string>();
  return {
    getItemAsync: async (key: string) => values.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
      values.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      values.delete(key);
    },
  };
});

// Sin medidas del dispositivo, `SafeAreaProvider` no dibuja nada.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@rnmapbox/maps', () => jest.requireActual('./mapbox'));

// En el CI, sin caché, la primera prueba de cada archivo compila lo que usa
// (React Native carga `Modal` y demás al primer uso) y puede pasar de los
// 5 segundos de Jest o del segundo que espera React Native Testing Library.
jest.setTimeout(30_000);
configure({ asyncUtilTimeout: 5000 });
