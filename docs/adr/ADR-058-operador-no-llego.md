# ADR-058: el cliente reporta que el operador no llegó y recupera la reserva

**Fecha:** 25 de diciembre de 2026 (#245); ampliado el mismo día (#250, #279)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/noShowReport.ts`, `GET` y `POST /services/:id/no-show`, `GET /services/:id`, `NO_SHOW_MARGIN_MINUTES` y `NO_SHOW_DEFAULT_ARRIVAL_MINUTES` en `shared` y la tabla `NoShowReport`

## Contexto

Pasados 5 minutos desde el pago, el cliente que cancela no recupera la reserva (ADR-055). Si el operador no llega, la falla no es del cliente. El spec #228 le deja reportarlo y recuperar la reserva completa, sin aprobación previa.

## Decisión

- **La hora de reporte la calcula el backend, en `noShowReportableFrom`:** confirmación del pago, más los minutos estimados de la cotización aceptada, más `NO_SHOW_MARGIN_MINUTES` (15). La hora exacta ya permite reportar. La confirmación se lee como en ADR-055 (`confirmedAt` o, si falta, `updatedAt`) y la hora actual sale de `Date` (ADR-041).
- **Sin minutos estimados se usan `NO_SHOW_DEFAULT_ARRIVAL_MINUTES` (30). Un valor guardado mayor que `QUOTE_ARRIVAL_MAX_MINUTES` cuenta como ese máximo (120).** Las cotizaciones anteriores a ADR-054 pueden traer cualquier entero positivo, y uno muy alto dejaría al cliente sin poder reportar.
- **`GET /services/:id/no-show` responde `reportableFrom`.** `POST` en la misma ruta reporta, sin cuerpo. Antes de la hora responde 409 `REPORT_TOO_EARLY` con `reportableFrom` y no cambia nada.
- **Solo el cliente dueño.** El operador asignado, otro usuario, un administrador o un servicio que no existe reciben 404 (ADR-022). Si el servicio no está `ACTIVE` con el pago `CONFIRMED`, `GET` y `POST` responden 409 `NOT_REPORTABLE`. La cancelación hace la misma comprobación (`readPaidState`) y conserva `INVALID_TRANSITION`: cada una dice qué acción no se pudo hacer (#279).
- **El reporte cierra el servicio con la misma función que la cancelación, `closePaidService`** (ADR-055): bloquea cuentas, pago y servicio en ese orden, exige el estado `ACTIVE` y el operador leído antes de bloquear, y deja `cancelledBy` en `CLIENT`. En esa transacción abre el caso de devolución (`OPERATOR_NO_SHOW`) por la reserva cobrada y guarda el reporte.
- **El reporte es una fila de `NoShowReport`**: servicio (único), perfil del cliente, perfil del operador y fecha. Los índices por cliente y por operador sirven para contar reportes por persona (ADR-060).
- **`GET /services/:id` trae `noShowReport` con la fecha, o `null`**, para el cliente, el administrador y el operador asignado de un servicio pagado o cancelado, también después de que se devuelve la reserva (ADR-060). Al operador reportado le agrega `arrivalMinutes` (los minutos que se contaron, `null` si la cotización no los traía) y `reportableFrom`, para que la app le diga el motivo (#250). Salen de `noShowReportableFrom`, la misma cuenta que dejó reportar.

## Consecuencias

- El backend no comprueba si el operador llegó: el reporte vale por la palabra del cliente. Comprobarlo con la ubicación es de #226.
- El operador puede completar el servicio antes de que el cliente reporte. En ese caso el reporte responde 409.
- Un servicio activo sin operador asignado no se puede reportar (409 `INVALID_TRANSITION`), porque el reporte guarda a quién se reporta.
- `POST` revisa las cuentas antes que el estado: si el cliente o el operador asignado eliminó la suya, responde 409 `INVALID_TRANSITION`, aunque el servicio ya no esté activo. También responde ese código si el servicio cambia entre la lectura y la escritura.
- Mientras el caso esté pendiente, el cliente lo ve en `GET /api/me/refund-cases` y no puede eliminar su cuenta (ADR-057).
- El caso del reporte se avisa por correo como los demás: el proceso de ADR-056 toma los casos pendientes sin mirar el motivo.
- La imagen anterior a #245 no conoce el motivo `OPERATOR_NO_SHOW` y su cliente de Prisma falla si lo lee. Con ella, `GET /api/me/refund-cases` (ADR-057) falla para el cliente que tenga un caso así; cancelar y el correo siguen funcionando.

## Alternativas descartadas

- Contar los reportes por el motivo del caso: el caso no guarda el operador ni el cliente, y exigiría cruzar pago y servicio.
- Un motivo en `POST /services/:id/cancel`: mezcla dos permisos y dos reglas de devolución.
- Responder 403 al operador asignado: el resto de rutas de cancelación responde 404 a quien no puede actuar.
