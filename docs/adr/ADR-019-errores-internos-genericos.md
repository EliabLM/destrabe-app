# ADR-019: los errores internos no salen en la respuesta

**Fecha:** 18 de noviembre de 2026 (#24)
**Estado:** Aceptado
**Aplica a:** `backend/src/middleware/errorHandler.ts` y toda ruta que responda un 5xx

## Contexto

Los errores 500 devolvían el mensaje interno, por ejemplo el de Prisma, y no quedaban en ningún log.

## Decisión

Un 5xx responde un mensaje genérico con el `requestId`. El mensaje, el código interno y la traza van solo al log, donde se buscan con ese `requestId`. Un 4xx sí lleva su mensaje y su código.

## Consecuencias

- Un error propio con `status` 5xx conserva su `code` en la respuesta (`MERCADOPAGO_ERROR`), pero no su mensaje.
- El mensaje de un error 4xx lo ve el cliente: no debe llevar datos internos.
