# Spec — 214: ayudante de evidencia para el PR

**Issue:** #214 · **Tipo:** chore · **Padre:** #212 · **Depende de:** #213

## Qué cambia

El dev no tiene cómo dejar evidencia de su cambio. Se agrega `scripts/evidencia.mjs`, un módulo y un comando que, sobre la API levantada con `npm run verificar`, guarda las llamadas con su respuesta, las capturas web y una consulta de solo lectura a la base local. Todo cae en `.verificar/evidencia/`, que git ya ignora.

## REQ-EVI-001: llamadas a la API

`entrar(teléfono)` inicia sesión con el OTP de prueba (`OTP_TEST_CODE`) y la versión vigente de los términos. El token vive solo en memoria: no se imprime ni se guarda. `llamar(método, ruta, cuerpo)` envía la sesión y guarda un archivo de texto por llamada (`01-GET-health-live.txt`) con método, ruta, estado, cuerpo enviado y cuerpo recibido.

- Los valores de `token`, `accessToken`, `refreshToken`, `idToken` y `code` se reemplazan por `[TAPADO]`. Las claves que nombran contraseñas, secretos, cookies o autorizaciones se renombran a `campo-tapado`.
- Un `Bearer …` o un JWT dentro de cualquier texto se reemplaza por `[TAPADO]`.
- Los archivos no incluyen cabeceras.

```gherkin
Escenario: el token no sale
  Dado un ingreso cuya respuesta trae un token
  Cuando se guarda la llamada
  Entonces el archivo dice [TAPADO] y el token no aparece en ningún archivo ni en lo que devuelve entrar
```

## REQ-EVI-002: capturas web

`capturar(pantallas)` abre cada pantalla (`{ nombre, ruta }`) con Playwright y guarda una captura de página completa en laptop (1366 px) y en celular (390 px), con el nombre `<pantalla>-<laptop|celular>-<ancho>.png`. Playwright se toma del proyecto o de `~/.local/share/qa-playwright`.

## REQ-EVI-003: consulta de solo lectura

`consultar(sql, nombre)` corre la consulta con `psql` contra la base local y guarda `consulta-<nombre>.txt` con la consulta y su resultado.

- Solo `SELECT` o `WITH`, una sola sentencia, sin palabras de escritura; la base la recibe además en modo solo lectura (`default_transaction_read_only`).
- La base debe ser `localhost` o `127.0.0.1` (la de `VERIFICAR_DATABASE_URL` o la de `npm run db:up`).
- El resultado pasa por el mismo tapado que las llamadas. La dirección de la base no se guarda.

## REQ-EVI-004: antes y después

`npm run evidencia -- <recorrido.mjs> --base <ref>` crea un worktree temporal en `<ref>`, levanta ahí la API, corre el recorrido con la carpeta `antes/`, apaga y borra el worktree; luego levanta la rama actual y corre el recorrido en `despues/`. Nunca hay dos servidores a la vez, y el servidor se apaga aunque el recorrido falle. Sin `--base` solo se hace el «después» en la carpeta de evidencia.

El recorrido es un módulo `.mjs` fuera del repo que exporta por defecto `async (ctx) => {…}` con `ctx = { api, entrar, llamar, capturar, consultar, url, carpeta }`.

```gherkin
Escenario: orden estricto
  Cuando se pide antes y después
  Entonces el orden es levantar-antes, recorrer, apagar-antes, quitar-worktree, levantar-después, recorrer, apagar-después
Escenario: el recorrido falla
  Entonces igual se apaga el servidor y se quita el worktree
```

## Pruebas

- Unitarias (`npm test`): tapado, nombres, llamadas con un servidor HTTP de mentira, entrada de sesión, capturas con un Playwright simulado, validación de la consulta, orden del ciclo antes/después e ignorado por git.
- Con base (`npm run test:db`, en el CI): `consultar` contra el Postgres del CI.
- No se puede correr en el VPS (sin Docker ni PostGIS): la consulta real contra la base y el ingreso con OTP. Se validan en el CI.
