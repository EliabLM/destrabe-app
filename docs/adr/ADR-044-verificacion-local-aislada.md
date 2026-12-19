# ADR-044: la verificación local no hereda el entorno ni toca bases remotas

**Fecha:** 19 de diciembre de 2026 (#213)
**Estado:** Aceptado
**Aplica a:** `scripts/verificar.mjs`, `backend/src/scripts/seedDev.ts` y los scripts `verificar` y `verificar:apagar` del `package.json`

## Contexto

El dev levanta la API de su worktree para ver el cambio antes del PR, en una máquina que también corre otros worktrees y, a veces, procesos de producción. Una API que heredara el entorno de quien la lanza podría arrancar con la base o los secretos equivocados.

## Decisión

- El entorno de la API se arma desde cero: de quien lo lanza solo pasan `PATH`, `HOME`, `TMPDIR` y `LANG`. Lo demás son valores fijos de desarrollo.
- La base debe estar en `localhost` o `127.0.0.1`. `VERIFICAR_DATABASE_URL` se acepta solo con ese host y, con ella, no se corre `db:up`. La semilla repite la comprobación.
- Solo entran los teléfonos de `OTP_TEST_NUMBERS` con `OTP_TEST_CODE`, que fuera de producción son el camino previsto ([ADR-017](./ADR-017-codigos-de-demo-y-pruebas.md)).
- El puerto es fijo (3301). Si está ocupado, el comando dice qué proceso lo tiene y de qué carpeta, y no lo mata.
- La API corre en su propio grupo de procesos y el PID queda en `.verificar/estado.json`. Apagar termina ese grupo; nunca busca por nombre.

## Consecuencias

- `db:up` publica el puerto 5432 y un volumen único: los worktrees comparten la misma base de desarrollo. Donde el 5432 ya está en uso o la base no tiene PostGIS, se usa `VERIFICAR_DATABASE_URL`.
- La semilla es idempotente y crea siempre los mismos dos usuarios; no sirve para probar con datos propios.
- Uso diario: sección «Verificar el cambio en el worktree» del README.
