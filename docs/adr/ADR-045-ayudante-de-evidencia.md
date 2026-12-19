# ADR-045: el ayudante de evidencia tapa lo sensible y solo lee la base

**Fecha:** 19 de diciembre de 2026 (#214)
**Estado:** Aceptado
**Aplica a:** `scripts/evidencia.mjs` y el script `evidencia` del `package.json`

## Contexto

La evidencia de un PR se sube a un repo público. El ayudante guarda llamadas a la API, capturas y el resultado de una consulta a la base local, y el dev solo debe poder mostrar datos de prueba.

## Decisión

- Todo cae en `.verificar/evidencia/`, que git ya ignora (`.verificar/`). El token de la sesión vive en memoria: no se imprime ni se guarda, y los archivos no llevan cabeceras.
- Tapado: el valor de `token`, `accessToken`, `refreshToken`, `idToken` pasan a `[TAPADO]`, y también `code` en lo que se envía (el OTP; en lo recibido queda, porque trae códigos de error); una clave que nombre contraseñas, secretos, cookies, autorización o claves de API se renombra a `campo-tapado`; un `Bearer …` o un JWT dentro de un texto se tapa. El resultado de la consulta pasa por el mismo tapado.
- La consulta exige `SELECT` o `WITH`, una sola sentencia, sin comentarios y sin palabras de escritura ni funciones `pg_*`; la base, además, recibe `default_transaction_read_only=on`. La lista puede rechazar una consulta legítima (por ejemplo, un texto con la palabra `set` fuera de comillas); la barrera que no depende de la lista es la base en solo lectura. Solo corre contra `localhost` o `127.0.0.1`, y la dirección no se guarda.
- Antes y después: el commit base se abre en un worktree temporal y se levanta, recorre y apaga antes de levantar la rama; el servidor se apaga aunque el recorrido falle. El worktree enlaza el `node_modules` del worktree principal, salvo `@destrabe/*`, que apunta a sus propios workspaces.
- Playwright no es dependencia del repo: se busca en `PLAYWRIGHT_MODULOS`, en `~/.local/share/qa-playwright/node_modules` y en el `node_modules` del directorio actual.

## Consecuencias

- Con el `node_modules` compartido, el `prisma generate` del worktree base reescribe el cliente de Prisma del principal; `levantar` lo regenera al subir la rama, de modo que el «después» queda correcto.
- El antes y el después usan la misma base local ([ADR-044](./ADR-044-verificacion-local-aislada.md)); un cambio de esquema solo aditivo no rompe al commit base.
- El tapado por nombre de clave no atrapa un secreto con un nombre inesperado dentro del cuerpo: `subir-evidencia.sh` rechaza además los textos con aspecto de credencial.
- Uso diario: sección «Dejar evidencia del cambio» del README.
