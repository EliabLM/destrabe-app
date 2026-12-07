# Spec: subir `pino` 10 y `pino-http` 11 juntos (#82)

## Qué cambia

`backend` pasa de `pino` 9 y `pino-http` 10 a `pino` 10 y `pino-http` 11. Van en un solo cambio: `pino-http` 11 trae su propio `pino` 10 y `pino-http` 10 trae `pino` 9, así que subir uno sin el otro deja dos copias de `pino` con tipos distintos y `tsc` falla en `requestLogger.ts` (TS2769).

## Comportamiento esperado

- `package-lock.json` tiene una sola copia de `pino` (sin `node_modules/pino-http/node_modules/pino`).
- `tsc` compila sin tocar `requestLogger.ts`; si no fuera así, solo se ajusta el tipo del logger.
- Las líneas de log por petición no cambian: `req.id`, método, ruta sin query, `statusCode` y los mismos niveles (`/health` en `silent` si responde bien, 4xx `warn`, 5xx `error`).

## Escenarios

- Las pruebas de logs existentes (`X-Request-Id`, sin query ni cabeceras, sondas de salud) pasan sin cambios.
- Build, lint y `format:check` en verde; la imagen Docker se prueba en la CI.

## Fuera de alcance

Pasar los `console` restantes al logger (#71), `LOG_LEVEL` (#66) y otras dependencias.
