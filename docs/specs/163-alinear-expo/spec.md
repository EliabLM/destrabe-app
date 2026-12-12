# Spec — 163: alinear la app con las versiones que pide Expo 58

**Issue:** #163 (origen: #156) · **Tipo:** chore (deps)

## Qué cambia

Expo publicó versiones nuevas para el SDK 58 y `expo-doctor` las exige, así que "Checks rápidos" falla en cualquier PR. Se alinean con `npx expo install --fix`, sin excluir paquetes de la revisión: `expo`, `expo-dev-client`, `expo-secure-store`, `expo-status-bar`, `react-native` y `react-native-screens`. Los paquetes que van atados a la versión de React Native, como `@react-native/jest-preset`, suben con ella.

`babel-preset-expo` pasa a estar declarado en `app/package.json`. `app/babel.config.js` lo usa por su nombre, pero llegaba a la raíz solo porque npm lo subía; con las versiones nuevas queda dentro de `expo` y la app no compila.

`app/app.json` no cambia: se descartan los plugins que agrega `expo install --fix`.

## Escenarios

- `npm run doctor -w @destrabe/app` termina sin errores. Antes de este cambio falla: es la prueba en rojo.
- `npm run ts:check -w @destrabe/app`, `npm test -w @destrabe/app`, `npm test` y `npm run lint` siguen en verde, sin cambiar pruebas.
- `package-lock.json` conserva una sola versión de TypeScript (#37).

## Fuera de alcance

Cambiar de SDK o actualizar otras dependencias.
