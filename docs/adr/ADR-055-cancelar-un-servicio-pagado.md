# ADR-055: cancelar un servicio pagado abre un caso de devolución

**Fecha:** 25 de diciembre de 2026 (#243); ampliado el mismo día (#245, #250)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/paidCancellation.ts`, `GET /services/:id/cancellation`, `POST /services/:id/cancel`, `PATCH /services/:id/status`, `backend/src/services/paymentSettlement.ts`, `CLIENT_REFUND_WINDOW_MINUTES` y `cancelServiceSchema` en `shared`, la tabla `RefundCase` y las columnas `Payment.confirmedAt`, `Service.cancelledAt` y `Service.cancelledBy`

## Contexto

Un servicio activo ya tiene la reserva pagada y no se podía cancelar (ADR-023). El spec #228 deja cancelar al cliente y al operador con una regla de devolución: completa si cancela el operador; completa si cancela el cliente hasta 5 minutos después del pago; ninguna después. La devolución se hace a mano, por fuera de la app.

## Decisión

- **La regla la calcula el backend, en `refundDecision`.** El operador siempre devuelve completa y no tiene hora límite. El cliente devuelve completa si la hora actual es menor o igual a `confirmedAt` más `CLIENT_REFUND_WINDOW_MINUTES` (5); un milisegundo después, ninguna. La hora sale de `Date` en el backend, para que las pruebas la controlen (ADR-041).
- **Los 5 minutos cuentan desde `Payment.confirmedAt`**, que `applyNotice` fija al confirmar. Un pago confirmado sin esa columna (antes de #243 o con la imagen anterior) usa su `updatedAt`.
- **Se consulta y luego se confirma, como el importe de la cotización (ADR-011).** `GET /services/:id/cancellation` responde `refund` (`FULL` o `NONE`), `refundAmount` y `refundableUntil` (`null` para el operador). `POST /services/:id/cancel` lleva `expectedRefund`; si la regla calculada al cancelar es otra, responde 409 `REFUND_CHANGED` con la regla actual en `details` y no cambia nada.
- **Solo el cliente dueño y el operador asignado.** Otro usuario, un administrador o un servicio que no existe reciben 404 (ADR-022). Un servicio que no está `ACTIVE` con el pago `CONFIRMED` responde 409. `PATCH /services/:id/status` rechaza `ACTIVE → CANCELLED` con 409 `CANCEL_CONFIRMATION_REQUIRED`, aunque la tabla de `serviceMachine.ts` admita esa transición para `CLIENT` y `OPERATOR`.
- **Bloqueos en el orden de ADR-023 y ADR-026:** cuentas del cliente y del operador (`FOR SHARE`), pago (`FOR UPDATE`) y servicio. Con las filas tomadas se vuelve a leer el estado, se calcula la regla y se mueve el servicio con `moveService` (`ACTIVE → CANCELLED`, con `cancelledAt` y `cancelledBy`), solo si el operador asignado sigue siendo el que se leyó antes de bloquear (#245); si cambió, 409. El caso se crea en la misma transacción. Dos cancelaciones simultáneas se ordenan en el pago: la segunda ve el servicio cancelado y responde 409.
- **Completar no bloquea el pago**, pero escribe con el estado de origen (`ACTIVE`). Si completa primero, la cancelación no mueve la fila y responde 409; si cancela primero, completar responde 409.
- **El caso de devolución es una fila de `RefundCase`**: pago, intento aprobado (si existe), valor, moneda, motivo (`OPERATOR_CANCELLED` o `CLIENT_CANCELLED`; ADR-057 agrega los de los cobros y ADR-058, `OPERATOR_NO_SHOW`), estado (`PENDING` o `DONE`), nota, quién lo cerró y fechas. Sin datos bancarios ni personales. `attemptId` es único: máximo un caso por intento. El valor es lo cobrado en el intento aprobado; sin intento (pagos anteriores a #234), la reserva del pago.
- **El pago sigue `CONFIRMED` y el intento `APPROVED` mientras el caso esté pendiente.** `REFUND_PENDING` sigue significando un cobro que no confirmó (ADR-051); lo que se debe por una cancelación queda en el caso.
- **Después de guardar**, el log registra `refund_case_opened` (ids, valor y motivo) y, si canceló el operador, `notifyClient` deja `operator_cancelled` en el log (ADR-029).

## Consecuencias

- Una cancelación sin devolución no crea caso: el pago queda `CONFIRMED` y la reserva no se devuelve.
- Solo esta vía y el reporte de que el operador no llegó (ADR-058) escriben `cancelledAt` y `cancelledBy`. Cancelar una solicitud o un servicio por confirmar, y el barrido de vencimientos, los dejan vacíos.
- El servicio cancelado no recibe cotizaciones: cotizar exige `PENDING` o `QUOTED`, y los cercanos solo muestran esos estados.
- El operador de un servicio cancelado sigue asignado, pero deja de recibir los datos del cliente (ADR-021, #250), también en la respuesta de cancelar.
- La app del operador cancela con `expectedRefund: FULL` sin consultar antes `GET /services/:id/cancellation`, porque su devolución es siempre completa. Si la regla cambiara, el servidor respondería 409 sin cancelar.
- La lista del administrador, el cierre del caso y el paso del pago a `REFUNDED` están en el [ADR-060](./ADR-060-cierre-de-devoluciones.md). El correo está en el [ADR-056](./ADR-056-correo-por-devolucion-nueva.md).
- Los casos de pagos tardíos o dobles y el bloqueo del borrado de cuenta con una devolución pendiente están en el [ADR-057](./ADR-057-caso-por-cobro-sin-confirmar.md). Ese bloqueo cubre también los casos de una cancelación.

## Alternativas descartadas

- Cancelar por `PATCH /services/:id/status`: no lleva lo que la persona vio sobre la devolución ni devuelve el caso.
- Marcar el intento aprobado como `REFUND_PENDING`: mezcla dos significados y el aviso de devolución del detalle (ADR-051) diría que el pago llegó tarde.
- Contar los 5 minutos desde `Payment.updatedAt`: cualquier escritura futura en el pago movería la ventana.
