# Spec — 217: alinear la app con los parches nuevos de Expo 58

**Issue:** #217 (origen: #216) · **Tipo:** chore (deps)

## Qué cambia

Expo publicó parches nuevos para el SDK 58 y `expo-doctor` los exige, así que "Checks rápidos" falla en cualquier PR, igual que en #163. Se alinean con `npx expo install --fix`: `expo` a ~58.1.4, `react-native-worklets` a 0.13.3 y `jest-expo` a ~58.0.17. En `package-lock.json` solo cambian esos paquetes y lo que traen por dependencia.

`app/app.json` no cambia: se descartan los plugins que agregue `expo install --fix`.

## Escenarios

- `npm run doctor -w @destrabe/app` termina sin errores. Antes de este cambio falla: es la prueba en rojo.
- `npm run ts:check -w @destrabe/app`, `npm test -w @destrabe/app` y `npm run lint` siguen en verde, sin cambiar pruebas.

## Fuera de alcance

Cambiar de SDK o actualizar otras dependencias.
