# Spec — 233: liberar al operador si la reserva no se paga en 10 minutos

**Basado en:** `docs/proposals/233-liberar-operador/proposal.md` · **Capabilities:** `service-lifecycle`, `quote-acceptance` y `payment-lifecycle` (modificadas)

## REQ-LO-001: hora límite

- Aceptar fija `payment.dueAt` en la hora de aceptar más 10 minutos.
- `GET /services/:id` incluye `payment.dueAt` para el cliente dueño y para el operador asignado.

## REQ-LO-002: liberar un servicio por confirmar

Liberar un servicio `AWAITING_PAYMENT`, en una transacción:

- El pago `PENDING` o `FAILED` queda `FAILED`.
- Se quitan el operador asignado y la cotización aceptada, y se borra la cotización de ese operador.
- `expiresAt` pasa a la hora de liberar más `SERVICE_TIMEOUT_MINUTES`, la misma duración de una solicitud nueva.
- El servicio queda `QUOTED` si tiene otras cotizaciones y `PENDING` si no.

Un servicio que ya no está por confirmar, o con el pago confirmado, no cambia.

## REQ-LO-003: el plazo vence con un barrido

El barrido periódico de vencimientos libera los servicios por confirmar cuyo `payment.dueAt` ya pasó o está vacío, y avisa al cliente (`payment_expired`, solo en el log, ADR-029).

```gherkin
Escenario: vence el plazo sin otras cotizaciones
  Dado un servicio por confirmar con una sola cotización
  Cuando el barrido corre después de la hora límite
  Entonces el servicio queda PENDING, sin operador ni cotizaciones
  Y su expiresAt se renueva
  Y vuelve a aparecer en /services/nearby

Escenario: vence el plazo con otra cotización
  Dado un servicio por confirmar con la cotización de A aceptada y una de B
  Cuando el barrido corre después de la hora límite
  Entonces el servicio queda QUOTED con la cotización de B
```

## REQ-LO-004: el operador se retira

`POST /services/:id/withdraw`, rol `OPERATOR`:

- Solo el operador asignado, con el servicio por confirmar. Libera el servicio y responde 200 con `{ id, status }`.
- Otro operador, o un servicio que no existe, recibe 404 (ADR-022). Con el servicio en otro estado, 409.

## REQ-LO-005: volver a cotizar y aceptar

- El operador liberado puede cotizar otra vez la misma solicitud.
- El cliente puede aceptar otra cotización. El pago del servicio pasa a `PENDING` con los importes de la nueva cotización y una hora límite nueva.

## REQ-LO-006: no se confirma después de la hora límite

- Un pago con `dueAt` vencido no se confirma, aunque el barrido no haya pasado. La simulación responde 409 `PAYMENT_EXPIRED` y el servicio no cambia.
- `POST /payments/:id/retry` tampoco reabre un pago vencido (409).

## REQ-LO-007: un solo resultado

Un pago que se cruza con el vencimiento o con el retiro deja un solo resultado: el servicio `ACTIVE` con el pago `CONFIRMED`, o liberado con el pago `FAILED`.

```gherkin
Escenario: pago y barrido cruzados
  Dado un servicio por confirmar con el pago PENDING
  Cuando a la vez se aprueba el pago y corre el barrido con el reloj después de la hora límite
  Entonces gana uno solo, en los dos órdenes
```

## REQ-LO-008: migración

Columna nula `Payment.dueAt`. Los pagos `PENDING` o `FAILED` de servicios por confirmar que ya existen reciben la hora de la migración más 10 minutos. No se borra nada.
