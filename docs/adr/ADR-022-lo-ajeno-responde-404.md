# ADR-022: lo ajeno responde 404

**Fecha:** 6 de julio de 2026 (cambio-004; #9, #16 y #81 la amplían)
**Estado:** Aceptado
**Aplica a:** las rutas de `services`, `quotes` y `payments`, y `backend/src/middleware/requireFeature.ts`

## Contexto

Un 403 confirma que el recurso existe. Con eso se puede averiguar qué servicios o pagos hay.

## Decisión

Si el recurso no existe o es de otra persona, la respuesta es la misma: 404 `NOT_FOUND`. También responden 404 una función apagada para el usuario y la simulación de pago cuando la pasarela no es el stub.

## Consecuencias

- El 403 queda para un rol que no puede usar la ruta.
- Tres rutas anteriores todavía responden 403 a un cliente que no es el dueño: `POST /payments/:id/init`, `POST /quotes/:id/accept` y `PATCH /services/:id/status`. Cancelar un servicio por confirmar (`AWAITING_PAYMENT`) sí responde 404 (#231). Una ruta nueva no debe copiar ese 403.
- `GET /services/:id/quotes` también revela si el servicio existe: un operador ajeno recibe 200 con una lista vacía, y 404 si no existe.
- Cotizar un servicio que ya no está abierto responde 409, y 404 si no existe. Un operador puede saber así que existe.
