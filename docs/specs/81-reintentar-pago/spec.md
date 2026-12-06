# Spec — 81: reintentar el pago o cancelar tras un rechazo

**Basado en:** `docs/proposals/81-reintentar-pago/proposal.md` · **Capabilities:** `payment-lifecycle` y `service-lifecycle` (modificadas)

Ambos requisitos exigen el flag `reintentoPago` activo para el usuario; si no, 404.

## REQ-RP-001: reintentar un pago rechazado

`POST /payments/:id/retry`, sin cuerpo. Responde 200 `{ id, status: "PENDING" }`.

- Solo el cliente dueño del servicio. Inexistente o de otro usuario: 404.
- Solo desde `FAILED`; `PENDING` o `CONFIRMED` → 409 `ALREADY_PROCESSED`.
- La transición `FAILED → PENDING` condiciona el estado de origen en la escritura (`updateMany` con `status: FAILED`). Si otro proceso lo cambió antes: 409.
- No toca `amount`, `commission` ni `operatorAmount`. Limpia `mpPaymentId` para que `init` registre la referencia nueva.

```gherkin
Escenario: reintento y pago aprobado
  Dado un servicio ACTIVE con Payment FAILED
  Cuando el dueño llama a retry, luego a init y simula "approved"
  Entonces el pago queda CONFIRMED
  Y el operador asignado completa el servicio

Escenario: pago PENDING o CONFIRMED → 409 ALREADY_PROCESSED
Escenario: otro usuario o flag apagado → 404
```

## REQ-RP-002: cancelar un servicio ACTIVE sin pago confirmado

`PATCH /services/:id/status` con `{ status: "CANCELLED" }` sobre un servicio `ACTIVE`:

- Lo puede pedir el cliente dueño o el operador asignado. Otro usuario: 404.
- Solo si el pago no está `CONFIRMED` (`FAILED`, `PENDING` o inexistente). Con pago `CONFIRMED` → 409 `INVALID_TRANSITION`.
- La escritura condiciona `status = ACTIVE` y pago no `CONFIRMED`; si cambió entre la lectura y la escritura → 409.
- Con el flag apagado el comportamiento es el de hoy (409 `INVALID_TRANSITION`).

```gherkin
Escenario: el dueño cancela tras un rechazo
  Dado un servicio ACTIVE con Payment FAILED
  Cuando el dueño envía { status: "CANCELLED" }
  Entonces el servicio queda CANCELLED

Escenario: el operador asignado cancela → CANCELLED
Escenario: pago CONFIRMED → 409
Escenario: usuario ajeno → 404
```

**Estado tras un rechazo (reemplaza la nota de #16):** el servicio `ACTIVE` con pago `FAILED` sale por dos caminos: reintentar el pago o cancelar el servicio.
