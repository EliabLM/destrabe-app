# Spec — 237: consultar el pago en Wompi al volver y antes de vencer el plazo

**Basado en:** `docs/proposals/237-consultar-pago-wompi/proposal.md` · **Capability:** `payment-lifecycle` (modificada)

## REQ-CW-001: configuración

- Con `PAYMENT_GATEWAY=wompi`, `WOMPI_PRIVATE_KEY` es obligatoria, con prefijo `prv_test_` o `prv_prod_` del mismo ambiente que las otras tres llaves. Si falta o no coincide, el backend no arranca; el error nombra la variable, nunca su valor. Se recorta al leerla.
- Con `stub`, no se pide y nada cambia.

## REQ-CW-002: dirección de regreso

Con Wompi, la dirección del checkout agrega `redirect-url` = `BETTER_AUTH_URL` + `/payments/return/<referencia del intento>`.

## REQ-CW-003: página de regreso

`GET /payments/return/:reference?id=<transacción>` no pide sesión y responde siempre 200 con la misma página, que pide volver a la app. No dice nada del pago.

- Si la referencia es de un intento sin transacción registrada (`PENDING` o `CLOSED`), y no se consultó hace menos de 5 segundos, el backend consulta Wompi y aplica el resultado como un aviso (ADR-051): aprobado confirma o queda por devolver, rechazado cierra el intento, pendiente no cambia nada.
- Con `id`, consulta `GET /v1/transactions/{id}`; sin `id`, busca por referencia. Una transacción cuya referencia no es la del intento se ignora.
- Una referencia desconocida, un intento que ya tiene transacción, un `id` con caracteres fuera de `[A-Za-z0-9-]` o de más de 64, y el stub no consultan nada.
- Si Wompi falla o tarda más de 5 segundos, la página responde igual y deja `payment_check_failed` en el log, sin llaves.

```gherkin
Escenario: el aviso no llegó y la persona vuelve del checkout
  Dado un intento abierto de $20.000 y una transacción APPROVED de 2000000 centavos en Wompi
  Cuando el navegador abre /payments/return/<referencia>?id=<transacción>
  Entonces el servicio queda activo y el pago confirmado

Escenario: el navegador trae una transacción de otra referencia
  Cuando el navegador abre la página con el id de una transacción de otro intento
  Entonces nada cambia

Escenario: aviso y consulta a la vez
  Cuando llegan el aviso APPROVED y la página de regreso con la misma transacción
  Entonces el servicio se activa una sola vez y el intento queda APPROVED
```

## REQ-CW-004: consulta antes de vencer el plazo

- Con Wompi activo, un proceso de fondo corre cada 15 segundos y consulta por referencia los intentos `PENDING` de pagos `PENDING` con el servicio por confirmar y `dueAt` aún vigente, que no se consultaron en los últimos 30 segundos. Toma hasta 50 por pasada, los de plazo más próximo primero.
- Un fallo de Wompi en un intento deja `payment_check_failed` y sigue con el siguiente.
- Liberar al operador (ADR-050) no espera esta consulta.

```gherkin
Escenario: Wompi no responde
  Dado un intento abierto y Wompi sin responder
  Cuando vence el plazo
  Entonces el barrido libera al operador a tiempo
  Y un APPROVED que llegue después deja el intento REFUND_PENDING por LATE
```

## REQ-CW-005: límite de consultas

Antes de consultar, el backend marca `PaymentAttempt.checkedAt` con el pago bloqueado. Una consulta del mismo intento dentro del intervalo (5 segundos desde la página, 30 desde el barrido) no llama a Wompi.
