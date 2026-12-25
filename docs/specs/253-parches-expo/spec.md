# Spec — 253: alinear la app con los parches nuevos de Expo 58

**Issue:** #253 · **Tipo:** chore (deps)

## Qué cambia

Expo publicó otros parches para el SDK 58 y `expo-doctor` los exige, así que "Checks rápidos" falla en cualquier PR (se vio en #229), igual que en #163 y #217. Se alinean con `npx expo install --check` y `--fix`: `expo`, `expo-linking`, `expo-splash-screen` y `jest-expo` quedan en la versión que pide el SDK. En `package-lock.json` solo cambian esos paquetes y lo que traen por dependencia.

`app/app.json` no cambia: se descartan los plugins que agregue `expo install --fix`.

## Escenarios

- `npm run doctor -w @destrabe/app` termina sin errores. Antes de este cambio falla: es la prueba en rojo.
- `npm run ts:check -w @destrabe/app`, `npm test -w @destrabe/app` y `npm run lint` siguen en verde, sin cambiar pruebas.

## Fuera de alcance

Cambiar de SDK, excluir paquetes de `expo-doctor` o actualizar otras dependencias.
