# Spec — 245: reportar que el operador no llegó

**Basado en:** `docs/proposals/245-reporte-operador-no-llego/proposal.md` · **Capability:** `service-lifecycle` (modificada)

## REQ-NS-001: desde cuándo

- Hora de reporte = hora de confirmación del pago + minutos estimados de la cotización aceptada + 15 minutos.
- Sin minutos estimados se usan 30. Un valor guardado mayor que 120 (ADR-054) cuenta como 120.
- La hora exacta ya permite reportar; un milisegundo antes, no.

## REQ-NS-002: consulta

`GET /services/:id/no-show` responde `{ reportableFrom }` al cliente dueño de un servicio activo.

## REQ-NS-003: reportar

`POST /services/:id/no-show`, sin cuerpo:

- Antes de la hora responde 409 `REPORT_TOO_EARLY` con `reportableFrom` y no cambia nada.
- Desde la hora, el servicio pasa a `CANCELLED` (`cancelledBy: CLIENT`), se guarda el reporte y se abre un caso `PENDING` con motivo `OPERATOR_NO_SHOW` por la reserva cobrada. Todo o nada.
- Responde el servicio con `refundCase` y `noShowReport`.

```gherkin
Escenario: límite exacto
  Dado un servicio pagado a las 10:00:00.000 con 40 minutos estimados
  Cuando el cliente reporta a las 10:54:59.999
  Entonces responde 409 REPORT_TOO_EARLY y el servicio sigue activo
  Pero si reporta a las 10:55:00.000
  Entonces el servicio queda cancelado con un reporte y un caso pendiente
```

## REQ-NS-004: quién y cuándo no

- Otro cliente, un operador (también el asignado), un administrador o un servicio que no existe reciben 404 (ADR-022).
- Un servicio que no está activo (por confirmar, completado o cancelado) responde 409.

## REQ-NS-005: el reporte

- Guarda el servicio, el cliente, el operador y la fecha. Hay máximo uno por servicio. Sin datos personales.
- `GET /services/:id` trae `noShowReport: { createdAt }` o `null` para el cliente, el administrador y el operador asignado con la reserva pagada.

## REQ-NS-006: concurrencia

- Dos reportes a la vez, o un reporte y una cancelación: gana uno solo y hay un solo caso.
- Reportar mientras el operador completa: gana una sola acción.

## REQ-NS-007: operador asignado bajo el cerrojo

Cancelar o reportar un servicio pagado responde 409 y no cambia nada si el operador asignado ya no es el que se leyó antes de bloquear.
