# ADR-065: `mysql2` se fuerza por encima de lo que pide Prisma

**Fecha:** 29 de diciembre de 2026 (#315)
**Estado:** Aceptado
**Aplica a:** `overrides` del `package.json` raíz y las actualizaciones de `prisma`

## Contexto

`prisma` 7.10.1 depende de `mysql2` 3.24.4 con versión exacta. Esa versión tiene el aviso [GHSA-f763-mv98-7rv9](https://github.com/advisories/GHSA-f763-mv98-7rv9) (inyección SQL con el modo `NO_BACKSLASH_ESCAPES`), corregido en 3.25.0. `npm audit fix --force` solo ofrece Prisma 8, un salto mayor. Destrabe usa PostgreSQL, así que Prisma no abre conexiones MySQL.

## Decisión

- El `package.json` raíz tiene un `overrides` de `mysql2` a `3.25.0`, en versión exacta. `better-auth` también lo recibe.
- `npm install` no reescribe una entrada que ya está en el lock: se actualizó con `npm update mysql2`.
- `dependencias.avisos.test.ts` comprueba que toda copia de `mysql2` en el lock sea de la serie 3 y 3.25.0 o posterior.

## Consecuencias

- Prisma corre con una `mysql2` distinta de la que declara. Al actualizar `prisma`, el CI debe seguir pasando `prisma generate`, `prisma migrate deploy` y el arranque de la imagen.
- Se quita cuando la Prisma que use el repo pida `mysql2` 3.25.0 o posterior. Se comprueba con `npm view prisma@<versión> dependencies.mysql2`. Con el `overrides` fuera, `npm audit --omit=dev` no debe mostrar el aviso. La prueba del lock se conserva.
