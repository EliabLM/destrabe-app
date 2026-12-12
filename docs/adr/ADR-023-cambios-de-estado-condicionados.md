# ADR-023: cada cambio de estado exige el estado de origen

**Fecha:** 6 de diciembre de 2026 (#16, #81, #23)
**Estado:** Aceptado
**Aplica a:** `backend/src/routes/services.routes.ts`, `backend/src/routes/quotes.routes.ts`, `backend/src/routes/payments.routes.ts` y `backend/src/services/paymentSettlement.ts`

## Contexto

Leer el estado y escribir después solo por `id` deja un hueco. Dos peticiones a la vez podían dejar un servicio cancelado con una cotización aceptada, o cancelado con el pago confirmado.

## Decisión

- **Toda transición escribe con `updateMany`** y pone el estado de origen en el `where`. Si no cambió ninguna fila, otra petición llegó antes y se responde 409.
- **Un servicio vencido no se cotiza ni se acepta**, aunque el barrido todavía no lo haya cancelado. `expiresAt` se revisa dentro de la transacción y la respuesta es 409 `SERVICE_EXPIRED`.
- **Al cotizar se bloquea la fila del servicio** (`FOR UPDATE`), para que una aceptación simultánea no cobre un importe distinto del guardado.
- **Al cancelar un `ACTIVE`, el pago se escribe antes que el servicio.** Así su fila queda bloqueada y una confirmación simultánea espera. Si la confirmación llegó primero, la cancelación responde 409.
- **El pago `PENDING` de un servicio cancelado pasa a `FAILED`** en la misma transacción, para que un webhook tardío no lo confirme.
- **El webhook y la simulación usan la misma función**, `settlePendingPayment`. Un webhook repetido responde el estado actual sin cambiar nada.

## Consecuencias

- El orden pago y después servicio no se puede invertir al cancelar.
- Un pago rechazado solo se reabre si el servicio sigue `ACTIVE`.
- Con una pasarela real, un cobro en curso podría completarse aunque el pago local ya esté en `FAILED`. Conciliarlo queda para #27.
