# Spec — 231: confirmar el servicio solo cuando se paga la reserva

**Basado en:** `docs/proposals/231-confirmar-con-reserva/proposal.md` · **Capabilities:** `service-lifecycle`, `quote-acceptance` y `payment-lifecycle` (modificadas)

## REQ-CR-001: aceptar deja el servicio por confirmar

`POST /quotes/:id/accept` pasa un servicio `QUOTED` a `AWAITING_PAYMENT`, con el operador y la cotización aceptada. Crea el pago `PENDING` con el importe, la comisión y el neto calculados en ese momento (ADR-012). Aceptar un servicio `AWAITING_PAYMENT` o `ACTIVE` responde 409 `ALREADY_ACCEPTED`.

```gherkin
Escenario: aceptar
  Dado un servicio QUOTED con una cotización de $200.000 y comisión del 10 %
  Cuando el cliente la acepta con el importe visto
  Entonces el servicio queda AWAITING_PAYMENT con el operador asignado
  Y el pago queda PENDING con amount 200000, commission 20000 y operatorAmount 180000
```

## REQ-CR-002: solo un pago confirmado activa el servicio

- La simulación aprobada y el webhook confirmado pasan el pago a `CONFIRMED` y el servicio de `AWAITING_PAYMENT` a `ACTIVE`, en una transacción.
- Si el servicio ya no está `AWAITING_PAYMENT`, no cambia nada y se responde 409.
- `PATCH /services/:id/status` no lleva a `ACTIVE` desde ningún estado. El cliente dueño recibe 409; el operador asignado y el admin reciben 403 (la ruta los rechaza antes de mirar la transición, porque el operador solo puede pedir `COMPLETED` y el admin no cambia estados); quien no es parte del servicio recibe 404.

## REQ-CR-003: se cobra la reserva

`POST /payments/:id/init` le pide a la pasarela la comisión guardada al aceptar y la devuelve como `amount`. Cambiar `PAYMENT_COMMISSION_RATE` después de aceptar no cambia ese valor.

## REQ-CR-004: rechazo y reintento

- Un pago rechazado queda `FAILED` y el servicio sigue `AWAITING_PAYMENT`.
- `POST /payments/:id/retry` reabre el pago (`FAILED → PENDING`) si el servicio sigue por confirmar, sin depender del flag `reintentoPago`. Con el servicio en otro estado responde 409.

## REQ-CR-005: el cliente cancela antes de pagar

- `PATCH /services/:id/status` con `CANCELLED` sobre un `AWAITING_PAYMENT`: solo el cliente dueño, sin flag. El servicio queda `CANCELLED` y el pago `PENDING` o `FAILED` queda `FAILED`, en una transacción.
- El operador asignado no cancela un servicio por confirmar (403); retirarse es de #233.
- Un servicio `ACTIVE` ya no se cancela, con o sin `reintentoPago` (409 al cliente dueño, 403 al operador asignado y al admin): después de la migración todos tienen el pago confirmado y cancelar un servicio pagado es del spec #228.

```gherkin
Escenario: cancelación y confirmación cruzadas
  Dado un servicio AWAITING_PAYMENT con el pago PENDING
  Cuando el cliente cancela y a la vez se simula el pago aprobado
  Entonces una responde 200 y la otra 409
  Y el servicio queda CANCELLED con el pago FAILED, o ACTIVE con el pago CONFIRMED
```

## REQ-CR-006: por confirmar no se completa y bloquea eliminar la cuenta

- Completar un `AWAITING_PAYMENT` responde 409 al operador asignado y al cliente dueño; el admin recibe 403.
- `DELETE /api/me` responde 409 `ACTIVE_SERVICE` si el cliente o el operador tienen un servicio `AWAITING_PAYMENT`, igual que con uno `ACTIVE`.

## REQ-CR-007: migración

- El enum `ServiceStatus` suma `AWAITING_PAYMENT` antes de `ACTIVE`, sin tocar los demás valores.
- Los servicios `ACTIVE` sin pago `CONFIRMED` (pago `PENDING`, `FAILED` o sin pago) pasan a `AWAITING_PAYMENT`. Conservan operador, cotización aceptada y pago. Los `ACTIVE` pagados y los demás estados no cambian. No se borra ninguna fila.

## REQ-CR-008: la app

- La etiqueta del estado nuevo es «Por confirmar».
- El detalle del cliente se actualiza solo mientras el servicio está por confirmar, lleva a Pago con el valor de la reserva y deja cancelar.
- Pago muestra la reserva, permite simular, reintentar tras un rechazo y cancelar.
