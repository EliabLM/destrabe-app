# ADR-019: los errores internos no salen en la respuesta

**Fecha:** 18 de noviembre de 2026 (#24)
**Estado:** Aceptado
**Aplica a:** `backend/src/middleware/errorHandler.ts` y toda ruta que responda un 5xx

## Contexto

Los errores 500 devolvían el mensaje interno, por ejemplo el de Prisma, y no quedaban en ningún log.

## Decisión

Un error que llega a `errorHandler` y termina en 5xx responde un mensaje genérico con el `requestId`. El mensaje, el código interno y la traza van solo al log, donde se buscan con ese `requestId`. Un 4xx sí lleva su mensaje y su código.

## Excepciones

Estas respuestas no pasan por `errorHandler`:

- **Invitaciones:** las dos rutas de `invitations.routes.ts` responden 500 sin `requestId` y descartan el error, que no queda en el log. Se arregla en #170.
- **Webhook de pagos:** un `MercadoPagoError` responde 502 con su propio mensaje, sin `requestId`, y el error no queda en el log. Ese mensaje no debe llevar datos internos.
- **Ingreso:** Better Auth responde los errores de `/api/auth`. Los 503 de los límites de SMS llevan un mensaje escrito para el usuario.
- **Salud:** `/health` y `/health/ready` responden 503 con `{ status: 'unavailable' }`.

## Consecuencias

- Una ruta nueva pasa sus errores a `next(err)` en vez de responder el 5xx ella misma.
- Un error propio con `status` 5xx que pasa por `errorHandler` conserva su `code` en la respuesta (`MERCADOPAGO_ERROR`), pero no su mensaje.
- El mensaje de un error 4xx lo ve el cliente: no debe llevar datos internos.
