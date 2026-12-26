# Propuesta — 245: reportar que el operador no llegó

**Issue:** #245 · **Spec padre:** #228 · **Rama:** `feature/245-reporte-operador-no-llego`

## Por qué

Si el operador no llega, el cliente solo puede cancelar. Pasados 5 minutos desde el pago pierde la reserva (ADR-055), aunque la falla sea del operador.

## Qué cambia

- El cliente puede reportar que el operador no llegó desde la hora del pago, más los minutos estimados de la cotización, más 15. Sin ese dato se usan 30 minutos.
- La API dice desde qué hora se puede reportar y rechaza un reporte anterior.
- El reporte cancela el servicio y abre un caso de devolución por la reserva completa en la misma transacción, sin aprobación previa.
- Queda guardado con la fecha, el cliente y el operador, para contar reportes (#247).
- El detalle del servicio dice si hubo reporte, para que el operador lo vea (#250).
- Cancelar un servicio pagado exige que el operador asignado siga siendo el mismo que se leyó antes de bloquear (revisión de #243).

## Alternativas descartadas

- Usar solo el caso de devolución como reporte: no guarda el operador ni el cliente, y contar por persona exigiría cruzar pago y servicio.
- Un motivo en `POST /services/:id/cancel`: mezcla dos permisos y dos reglas, y el operador no puede reportar.

## Fuera de alcance

La lista del administrador (#247), el correo (#248), las pantallas (#249 a #251), comprobar la llegada con la ubicación (#226) y sancionar operadores. No se llama a Wompi ni se devuelve dinero real.

## Rollback

La imagen anterior no usa la tabla nueva, pero su cliente de Prisma no conoce el motivo `OPERATOR_NO_SHOW` y falla si lee un caso con él. Con ella falla `GET /api/me/refund-cases` del cliente que tenga un caso así. El servicio reportado sigue cancelado. Quitar la tabla exige un SQL revisado aparte.
