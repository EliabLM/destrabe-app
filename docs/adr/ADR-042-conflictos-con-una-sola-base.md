# ADR-042: los conflictos nacen de `ConflictError`

**Fecha:** 12 de diciembre de 2026 (#167)
**Estado:** Aceptado
**Aplica a:** `backend/src/lib/errors.ts`, `backend/src/middleware/errorHandler.ts` y toda ruta que responda un 409 o reciba el webhook de pagos

## Contexto

`ConflictError` traía fijo el código `INVALID_TRANSITION`. Cada conflicto nuevo copió su forma, algunas rutas escribían el 409 a mano y el webhook de pagos repetía el trabajo de `errorHandler`.

## Decisión

- Un conflicto del backend es un `ConflictError` o una clase que lo extiende. Recibe el mensaje, el código (`INVALID_TRANSITION` si no se indica) y, si hace falta, `details`.
- La ruta lo lanza o lo pasa a `next(err)`, y `errorHandler` escribe la respuesta.
- `details` se agrega al cuerpo de la respuesta, como el `amount` de `QUOTE_CHANGED`.
- El webhook de pagos responde `code: 'UNAUTHORIZED'` a un 401 de la pasarela, aunque MercadoPago lo lance como `INVALID_SIGNATURE`.

## Consecuencias

- Lo que vaya en `details` lo ve el cliente: no debe llevar datos internos.
- `details` no debe usar los nombres `error` ni `code`, porque los reemplazaría.
