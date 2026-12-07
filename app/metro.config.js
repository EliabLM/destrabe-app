/* eslint-disable @typescript-eslint/no-require-imports */
// Desde Expo SDK 52, `expo/metro-config` detecta el monorepo (workspaces de npm)
// y configura watchFolders y nodeModulesPaths por sí solo.
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

// `inlineRem: 16`: NativeWind usa 14 por defecto y rompería los pasos de 4 px.
module.exports = withNativeWind(getDefaultConfig(__dirname), {
  input: './global.css',
  inlineRem: 16,
});
/* eslint-enable @typescript-eslint/no-require-imports */
