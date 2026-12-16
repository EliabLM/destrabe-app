# ADR-043: `effect` se fuerza por encima de lo que pide Prisma

**Fecha:** 15 de diciembre de 2026 (#208)
**Estado:** Aceptado
**Aplica a:** `overrides` del `package.json` raíz y las actualizaciones de `prisma`

## Contexto

`prisma` 7.10.1 trae `@prisma/config` 7.10.1, que pide `effect` 3.20.0 exacto. Esa versión tiene el aviso [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw), corregido en 3.22.1.

## Decisión

- El `package.json` raíz tiene un `overrides` de `effect` a `^3.22.1`, limitado a lo que pide `@prisma/config`.
- `dependencias.avisos.test.ts` comprueba que las copias de `effect` en el lock sean de la serie 3 y 3.22.1 o posteriores.

## Consecuencias

- Prisma corre con una versión de `effect` distinta de la que declara. Al actualizar `prisma` o `effect`, el CI debe seguir pasando `prisma generate`, `prisma migrate deploy` y el arranque de la imagen.
- Se quita cuando la Prisma 7 que use el repo traiga `effect` 3.22.1 o posterior. Se comprueba con `npm view @prisma/config@<versión> dependencies.effect`, con la versión de `@prisma/config` que instala esa Prisma. La prueba del lock se conserva.
