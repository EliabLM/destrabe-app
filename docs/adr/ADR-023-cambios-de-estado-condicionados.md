# ADR-023: cada cambio de estado exige el estado de origen

**Fecha:** 6 de diciembre de 2026 (#16, #81, #23, #169)
**Estado:** Aceptado
**Aplica a:** `backend/src/routes/services.routes.ts`, `backend/src/routes/quotes.routes.ts`, `backend/src/routes/payments.routes.ts`, `backend/src/services/paymentSettlement.ts` y `backend/src/services/serviceMachine.ts`

## Contexto

Leer el estado y escribir después solo por `id` deja un hueco. Dos peticiones a la vez podían dejar un servicio cancelado con una cotización aceptada, o cancelado con el pago confirmado.

## Decisión

- **Las transiciones escriben con el estado de origen en el `where`**, casi siempre con `updateMany`. Si una petición no cambió ninguna fila, otra llegó antes y se responde 409. La excepción es `PENDING → QUOTED`, en el punto del bloqueo.
- **Solo aceptar una cotización pone un servicio en `ACTIVE`.** En `serviceMachine.ts`, `QUOTED → ACTIVE` es de `system`, como `PENDING → QUOTED`: el usuario no pide el estado, resulta de otra acción. Así `PATCH /services/:id/status` no puede activar un servicio sin operador, pago ni revisión de `expiresAt`.
- **Un servicio vencido no se cotiza ni se acepta**, aunque el barrido todavía no lo haya cancelado. `expiresAt` se revisa dentro de la transacción y la respuesta es 409 `SERVICE_EXPIRED`.
- **Al cotizar se bloquea la fila del servicio** (`FOR UPDATE`), para que una aceptación simultánea no cobre un importe distinto del guardado. Con la fila bloqueada se vuelve a leer el estado, y por eso `PENDING → QUOTED` puede escribir con `update` solo por `id`.
- **Al cancelar un `ACTIVE`, el pago se escribe antes que el servicio.** Así su fila queda bloqueada y una confirmación simultánea espera. Si la confirmación llegó primero, la cancelación responde 409.
- **El pago `PENDING` de un servicio cancelado pasa a `FAILED`** en la misma transacción, para que un webhook tardío no lo confirme.
- **El webhook y la simulación usan la misma función**, `settlePendingPayment`. Un webhook repetido responde el estado actual sin cambiar nada.

## Consecuencias

- Quitar el `FOR UPDATE` de la cotización abre la carrera: `PENDING → QUOTED` podría pisar una cancelación. Sin ese bloqueo, la escritura debe exigir el estado de origen.
- El orden pago y después servicio no se puede invertir al cancelar.
- Un pago rechazado solo se reabre si el servicio sigue `ACTIVE`.
- Con una pasarela real, un cobro en curso podría completarse aunque el pago local ya esté en `FAILED`. Conciliarlo queda para #27.
