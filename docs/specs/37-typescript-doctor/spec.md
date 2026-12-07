# Spec: TypeScript unificado y `expo-doctor` en CI (#37)

## Qué cambia

- Hoy `package-lock.json` tiene dos TypeScript: 5.9.3 (raíz, backend, shared, `typescript-eslint`) y 6.0.3 (la app, la que pide Expo SDK 58).
- `typescript-eslint` 8.x admite `>=4.8.4 <6.1.0`, así que la raíz y el backend pasan a `~6.0.3` y queda una sola versión.
- TypeScript 6 deprecia `moduleResolution: node` (node10): `tsconfig.base.json` añade `ignoreDeprecations: "6.0"` hasta migrar antes de TypeScript 7.
- El job «Checks rápidos» de CI ejecuta `npm run doctor -w @destrabe/app` (`expo-doctor`) y falla si encuentra errores. Para que pase, las dependencias de Expo de la app se alinean con las que espera SDK 58 (`expo install --fix`).

## Escenarios

- `package-lock.json` contiene una sola versión de `typescript`.
- `.github/workflows/ci.yml` ejecuta `npm run doctor -w @destrabe/app` en el job `checks`.
- `npm run build`, `ts:check`, `lint` y `npm test` siguen en verde con TypeScript 6.
- Si una dependencia de Expo se desalinea, `expo-doctor` sale con código distinto de 0 y el job falla.

## Fuera de alcance

Migrar la resolución de módulos a `node16`/`bundler`.
