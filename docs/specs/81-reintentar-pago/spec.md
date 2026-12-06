# Spec — 81: reintentar el pago o cancelar tras un rechazo

**Basado en:** `docs/proposals/81-reintentar-pago/proposal.md` · **Capabilities:** `payment-lifecycle` y `service-lifecycle` (modificadas)

Ambos requisitos exigen el flag `reintentoPago` activo para el usuario. Con el flag apagado, `retry` responde 404 y la cancelación de un servicio `ACTIVE` mantiene el 409 de hoy (REQ-RP-002).

## REQ-RP-001: reintentar un pago rechazado

`POST /payments/:id/retry`, sin cuerpo. Responde 200 `{ id, status: "PENDING" }`.

- Solo el cliente dueño del servicio. Inexistente o de otro usuario: 404.
- Solo desde `FAILED`; `PENDING` o `CONFIRMED` → 409 `ALREADY_PROCESSED`.
- Solo si el servicio sigue `ACTIVE`: un servicio cancelado no reabre su pago (409).
- La transición `FAILED → PENDING` condiciona el estado de origen en la escritura (`updateMany` con `status: FAILED` y `service: { status: ACTIVE }`). Si otro proceso lo cambió antes: 409.
- No toca `amount`, `commission` ni `operatorAmount`. Limpia `mpPaymentId` para que `init` registre la referencia nueva.

```gherkin
Escenario: reintento y pago aprobado
  Dado un servicio ACTIVE con Payment FAILED
  Cuando el dueño llama a retry, luego a init y simula "approved"
  Entonces el pago queda CONFIRMED
  Y el operador asignado completa el servicio

Escenario: pago PENDING o CONFIRMED → 409 ALREADY_PROCESSED
Escenario: servicio cancelado → retry 409 y el pago sigue FAILED
Escenario: otro usuario o flag apagado → 404
```

## REQ-RP-002: cancelar un servicio ACTIVE sin pago confirmado

`PATCH /services/:id/status` con `{ status: "CANCELLED" }` sobre un servicio `ACTIVE`:

- Lo puede pedir el cliente dueño o el operador asignado. Otro usuario: 404.
- Solo si el pago no está `CONFIRMED` (`FAILED`, `PENDING` o inexistente). Con pago `CONFIRMED` → 409 `INVALID_TRANSITION`.
- Si el pago está `PENDING`, pasa a `FAILED` en la misma transacción (`prisma.$transaction`) que la cancelación; así un `simulate` o webhook tardío cae en 409 y no confirma el pago de un servicio cancelado.
- La escritura condiciona `status = ACTIVE` y pago no `CONFIRMED`; si cambió entre la lectura y la escritura → 409.
- Con el flag apagado el comportamiento es el de hoy (409 `INVALID_TRANSITION`).

```gherkin
Escenario: el dueño cancela tras un rechazo
  Dado un servicio ACTIVE con Payment FAILED
  Cuando el dueño envía { status: "CANCELLED" }
  Entonces el servicio queda CANCELLED

Escenario: el operador asignado cancela → CANCELLED
Escenario: cancelar con el pago PENDING → el pago queda FAILED y simulate approved da 409
Escenario: pago CONFIRMED → 409
Escenario: usuario ajeno → 404
```

**Estado tras un rechazo (reemplaza la nota de #16):** el servicio `ACTIVE` con pago `FAILED` sale por dos caminos: reintentar el pago o cancelar el servicio.

**Pendiente para #27:** con MercadoPago real, un cobro en curso podría completarse en la pasarela aunque el pago local ya esté `FAILED`; habrá que conciliarlo o reembolsarlo cuando se integre.
