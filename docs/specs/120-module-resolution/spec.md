# Spec: dejar `moduleResolution: node` antes de TypeScript 7 (#120)

## Qué cambia

- `tsconfig.base.json` usaba `moduleResolution: "node"` (node10), obsoleto en TypeScript 6 y eliminado en 7, con `ignoreDeprecations: "6.0"` como parche (#37).
- Pasa a `module: "nodenext"` y `moduleResolution: "nodenext"` y se quita `ignoreDeprecations`. `node16` no sirve: no deja que el backend (CommonJS) importe `better-auth`, que es solo ESM (TS1479); `nodenext` sí lo permite.
- Backend y shared siguen emitiendo CommonJS (sus `package.json` no declaran `"type": "module"`), así que el código generado no cambia.
- La app ya sobrescribe `module: ESNext` y `moduleResolution: bundler`; no cambia.

## Escenarios

- `tsconfig.base.json` no contiene `ignoreDeprecations` ni `moduleResolution: "node"`.
- `npm run build -w @destrabe/shared`, `npm run build -w @destrabe/backend` y `npm run ts:check -w @destrabe/app` terminan sin errores.
- `npm test` y `npm run lint` siguen en verde.

## Fuera de alcance

Subir a TypeScript 7.
