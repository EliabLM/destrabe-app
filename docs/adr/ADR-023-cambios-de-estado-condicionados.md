# ADR-023: cada cambio de estado exige el estado de origen

**Fecha:** 6 de diciembre de 2026 (#16, #81, #23, #169); ampliado el 25 de diciembre de 2026 (#231, #243, #245) y el 26 de diciembre de 2026 (#233, #234)
**Estado:** Aceptado
**Aplica a:** `backend/src/routes/services.routes.ts`, `backend/src/routes/quotes.routes.ts`, `backend/src/routes/payments.routes.ts`, `backend/src/services/paymentSettlement.ts`, `backend/src/services/serviceRelease.ts`, `backend/src/services/paidCancellation.ts`, `backend/src/services/noShowReport.ts` y `backend/src/services/serviceMachine.ts`

## Contexto

Leer el estado y escribir después solo por `id` deja un hueco. Dos peticiones a la vez podían dejar un servicio cancelado con una cotización aceptada, o cancelado con el pago confirmado.

Desde #231 (ADR-048) aceptar una cotización ya no activa el servicio. Lo deja por confirmar (`AWAITING_PAYMENT`) hasta que se paga la reserva.

## Decisión

- **Las transiciones del servicio están en `serviceMachine.ts` y se escriben con el estado de origen en el `where`.** `moveService` revisa la tabla de transiciones y escribe con `updateMany`. Aceptar, confirmar el pago, cancelar, liberar y completar la usan. Si no cambió ninguna fila, otra petición llegó antes y se responde 409. Hay dos excepciones: `PENDING → QUOTED`, en el punto del bloqueo, y el barrido de vencimientos (ADR-024), que escribe en SQL con el estado de origen en el `WHERE`.
- **Aceptar pasa `QUOTED → AWAITING_PAYMENT`.** Es de `system`: el usuario no pide el estado, resulta de aceptar.
- **Solo un pago confirmado pone un servicio en `ACTIVE`.** `AWAITING_PAYMENT → ACTIVE` es de `system` y solo lo escribe `applyNotice`, en `paymentSettlement.ts`. Así `PATCH /services/:id/status` no puede activar un servicio a ningún usuario.
- **Un servicio vencido no se cotiza ni se acepta**, aunque el barrido todavía no lo haya cancelado. `expiresAt` se revisa dentro de la transacción y la respuesta es 409 `SERVICE_EXPIRED`.
- **Al cotizar se bloquea la fila del servicio** (`FOR UPDATE`), para que una aceptación simultánea no cobre un importe distinto del guardado. Con la fila bloqueada se vuelve a leer el estado, y por eso `PENDING → QUOTED` puede escribir con `update` solo por `id`.
- **Confirmar bloquea en este orden:** las cuentas del cliente y del operador (`FOR SHARE`, ADR-026), el pago (`FOR UPDATE`) y el servicio (`AWAITING_PAYMENT → ACTIVE`), en una transacción. Si el servicio ya no está por confirmar o no tiene operador, no se confirma: la simulación responde 409 y el cobro que trae el webhook queda por devolver (ADR-051).
- **Al cancelar un servicio por confirmar, el pago se escribe antes que el servicio.** El pago `PENDING` o `FAILED` pasa a `FAILED`, así su fila queda bloqueada y una confirmación simultánea espera. Si la confirmación llegó primero, la cancelación responde 409. Solo cancela el cliente dueño, sin flag.
- **Reabrir un pago rechazado bloquea primero su fila** (`FOR UPDATE`) y solo lo reabre si el servicio sigue por confirmar. Así se ordena con la cancelación sobre la misma fila.
- **Liberar un servicio por confirmar (ADR-050) pasa `AWAITING_PAYMENT → QUOTED` o `→ PENDING`.** Es de `system` (el barrido) y de `OPERATOR` (el retiro). `PATCH /services/:id/status` no le deja al operador otro destino que `COMPLETED`, así que solo se llega por esas dos vías. Bloquea el pago antes que el servicio, como cancelar.
- **Un servicio `ACTIVE` se cancela solo con `POST /services/:id/cancel` (ADR-055) o con el reporte `POST /services/:id/no-show` (ADR-058).** Ambos bloquean cuentas, pago y servicio, en ese orden, y escriben `ACTIVE → CANCELLED` con el estado de origen y el operador asignado en la condición. `PATCH /services/:id/status` responde 409 `CANCEL_CONFIRMATION_REQUIRED`.
- **El webhook y la simulación aplican el resultado con la misma función**, `applyNotice`. Un webhook repetido responde el estado del intento sin cambiar nada.

## Consecuencias

- Quitar el `FOR UPDATE` de la cotización abre la carrera: `PENDING → QUOTED` podría pisar una cancelación. Sin ese bloqueo, la escritura debe exigir el estado de origen.
- El orden cuentas, pago y servicio no se puede invertir. Cancelar, reabrir y liberar toman primero el pago.
- Un pago rechazado solo se reabre si el servicio sigue por confirmar.
- Un servicio por confirmar no se cancela por vencimiento: con la hora límite vencida se libera (ADR-050) y su solicitud vuelve a recibir cotizaciones.
- Con una pasarela real, un cobro en curso podría completarse aunque el pago local ya esté en `FAILED`. Ese cobro queda por devolver (ADR-051).
- La migración de #231 pasó a `AWAITING_PAYMENT` los servicios `ACTIVE` que no tenían el pago confirmado, sin borrar datos. Los que no tenían operador (#169) solo se pueden cancelar.
