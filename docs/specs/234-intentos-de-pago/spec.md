# Spec — 234: guardar cada intento de pago y marcar los pagos tardíos o dobles

**Basado en:** `docs/proposals/234-intentos-de-pago/proposal.md` · **Capability:** `payment-lifecycle` (modificada)

## REQ-IP-001: el intento

- Tiene una referencia única, el valor de la reserva en pesos, la moneda `COP`, un estado y sus fechas.
- El valor no cambia después de creado, aunque el pago del servicio tome otros importes.
- Estados: abierto (`PENDING`), aprobado (`APPROVED`), rechazado (`DECLINED`), cerrado sin resultado (`CLOSED`) y pendiente de devolución (`REFUND_PENDING`).

## REQ-IP-002: iniciar el pago

- `POST /payments/:id/init` crea el intento y devuelve su `reference`, o devuelve el que siga abierto.
- Solo crea otro si el anterior terminó sin aprobarse.
- Con el plazo vencido responde 409 `PAYMENT_EXPIRED`. Con el pago ya procesado, 409 `ALREADY_PROCESSED`.

## REQ-IP-003: confirmar

- El aviso trae `reference`, `transactionId`, `amount`, `currency` y `status`. Si falta algo, 400.
- Confirma el servicio solo si el intento está abierto, el valor y la moneda coinciden, el plazo no venció y el servicio sigue por confirmar.
- Un rechazo cierra el intento abierto como `DECLINED` y deja el pago `FAILED`. El rechazo de un intento que ya terminó no cambia nada.
- El webhook responde el estado del intento.

## REQ-IP-004: pendiente de devolución

Un cobro aprobado que no confirma deja el intento `REFUND_PENDING` con lo recibido y el motivo:

| Motivo            | Cuándo                                                              |
| ----------------- | ------------------------------------------------------------------- |
| `DUPLICATE`       | La reserva ya estaba pagada                                         |
| `AMOUNT_MISMATCH` | El valor o la moneda no coinciden                                   |
| `SERVICE_CHANGED` | El servicio ya no está por confirmar                                |
| `LATE`            | Venció el plazo, o el intento terminó antes de llegar la aprobación |

- El servicio y el pago no cambian.
- El log registra `payment_refund_pending` con los identificadores, el valor y el motivo, sin datos personales.
- Una segunda transacción aprobada con la misma referencia queda en su propia fila.
- Un cobro aprobado con una referencia desconocida responde 404 y queda en el log (`payment_unknown_reference`).

```gherkin
Escenario: aviso tardío de una aceptación anterior
  Dado un intento abierto de $20.000 y un servicio que se libera por falta de pago
  Y el cliente acepta otra cotización, con una reserva de $30.000
  Cuando llega aprobado el intento de $20.000
  Entonces ese intento queda pendiente de devolución
  Y el servicio sigue por confirmar, con la reserva de $30.000 sin pagar

Escenario: pago doble
  Dado un intento rechazado y un segundo intento aprobado
  Cuando llega aprobado el primero
  Entonces queda pendiente de devolución con motivo DUPLICATE
  Y el servicio sigue activo
```

## REQ-IP-005: aviso repetido

El mismo aviso, repetido o simultáneo, responde el mismo estado y no cambia nada.

## REQ-IP-006: cancelar y liberar

Cancelar un servicio por confirmar o liberar al operador cierra el intento abierto (`CLOSED`).

## REQ-IP-007: pago simulado

`POST /payments/:id/simulate` reutiliza o crea el intento y lo aprueba o lo rechaza en una sola transacción. Sus respuestas no cambian.
