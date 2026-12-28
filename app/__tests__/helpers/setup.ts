import { configure } from '@testing-library/react-native';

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

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@rnmapbox/maps', () => jest.requireActual('./mapbox'));

jest.mock('expo-image-picker', () => jest.requireActual('./imagePicker'));

jest.mock('expo-image-manipulator', () =>
  jest.requireActual('./imageManipulator'),
);

jest.setTimeout(30_000);
configure({ asyncUtilTimeout: 5000 });
