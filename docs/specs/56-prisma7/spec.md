# Spec: subir Prisma 7 (#56, parte 1)

## Qué cambia

`prisma` y `@prisma/client` pasan de 5.22 a 7. Vitest 5 va en otro PR y `.github/dependabot.yml` en otro más.

- La URL de la base sale de `schema.prisma` (Prisma 7 la rechaza ahí: P1012) y pasa a `prisma.config.ts` en la raíz, que también fija la ruta del esquema y de las migraciones. Los comandos `prisma …` se siguen lanzando desde la raíz del repo.
- Prisma 7 exige un adaptador de controlador: `PrismaClient` sin opciones lanza error al crearse. `backend/src/lib/prisma.ts` exporta `createPrismaClient()` (con `@prisma/adapter-pg` y `DATABASE_URL`) y todo el backend y las pruebas con DB lo usan en lugar de `new PrismaClient()`.
- El generador queda en `prisma-client-js` (sigue generando en `node_modules`, así que no cambian los imports ni el Dockerfile salvo copiar `prisma.config.ts` a la imagen de ejecución).

## Comportamiento esperado

- Sin cambios de comportamiento del backend: mismas consultas, mismas migraciones (no se edita ninguna, ni se añade una).
- `prisma migrate deploy` (entrypoint de la imagen y `npm start`) sigue aplicando las migraciones con `DATABASE_URL`.
- `prisma generate` y `prisma validate` no necesitan `DATABASE_URL`.

## Escenarios

- `schema.prisma` no declara `url` en el `datasource`; `prisma.config.ts` lo declara.
- `createPrismaClient()` devuelve un cliente sin conectar al crearse.
- La suite unitaria, `lint`, `format:check` y `build` pasan; la suite DB y la imagen se prueban en la CI (el VPS no tiene PostGIS).

## Fuera de alcance

Vitest 5 y `@vitest/coverage-v8` 5; `.github/dependabot.yml`. El `ci.yml` usa `prisma db execute --url` y `migrate diff --shadow-database-url`, que Prisma 7 ya no admite: lo ajusta el dueño del repo (`.github/`).
