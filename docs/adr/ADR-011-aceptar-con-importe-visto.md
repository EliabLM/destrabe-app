# ADR-011: aceptar la cotización con el importe que el cliente vio

**Fecha:** 18 de noviembre de 2026 (#62)
**Estado:** Aceptado
**Aplica a:** `acceptQuoteSchema` en `shared`, `backend/src/routes/quotes.routes.ts` y la aceptación en la app

## Contexto

Cuando el operador vuelve a cotizar, reemplaza su cotización anterior. Podía subir el precio justo antes de que el cliente aceptara, y el cliente pagaría un importe que no vio.

## Decisión

La app envía en `expectedAmount` el importe que mostró. El backend lo compara con el guardado dentro de la transacción que bloquea el servicio, antes de crear el pago. Si difiere, responde 409 `QUOTE_CHANGED` con el importe actual y no cambia nada.

## Consecuencias

- `expectedAmount` es obligatorio: una app sin ese campo recibe 400.
- Ante un `QUOTE_CHANGED`, la app muestra el importe nuevo y la persona decide otra vez. No acepta por ella.

## Alternativas descartadas

- Comparar fuera de la transacción: el precio puede cambiar entre la lectura y el pago.
- Guardar una versión de la cotización: necesita una migración, y al cliente solo le importa el importe.
