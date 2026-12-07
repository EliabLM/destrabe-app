# Spec: subir Vitest a 5 (#56, parte 2)

## Qué cambia

`vitest` y `@vitest/coverage-v8` pasan de 4.1.x a 5.1.x, juntos, en el `package.json` de la raíz y en `backend/package.json`. Se regenera `package-lock.json` con `npm install`. No cambia código de producción ni las pruebas ni las configs (`vitest.config.ts`, `vitest.db.config.ts`, `vitest.coverage.config.ts`).

La parte de Prisma 7 de #56 va en otro PR (#122) y no se toca aquí.

## Comportamiento esperado

- Sin cambios de comportamiento en el backend ni en `shared`.
- `npm test`, `npm run test:db` y `npm run test:coverage` siguen funcionando con las mismas pruebas y los mismos umbrales.

## Escenarios

- Dado Vitest 5 y las pruebas existentes, cuando se ejecuta `npm test`, entonces pasan todas sin editarlas.
- Dado `@vitest/coverage-v8` 5 con `vitest` 5, cuando se instalan las dependencias, entonces no hay conflicto de peer dependencies.
- No hay código que probar en RED: la subida no exige cambios de código.
