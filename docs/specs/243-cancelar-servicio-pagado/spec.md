# Spec — 243: cancelar un servicio pagado con las reglas de devolución

**Basado en:** `docs/proposals/243-cancelar-servicio-pagado/proposal.md` · **Capability:** `service-lifecycle` (modificada)

## REQ-CP-001: quién cancela

- Solo un servicio `ACTIVE` se cancela por esta vía. El cliente dueño y el operador asignado pueden hacerlo.
- Otro cliente, otro operador o un servicio que no existe responden 404 (ADR-022).
- Un servicio que no está activo (por confirmar, completado o cancelado) responde 409.
- `PATCH /services/:id/status` no cancela un servicio activo: responde 409 `CANCEL_CONFIRMATION_REQUIRED`.

## REQ-CP-002: la regla de devolución

| Quién cancela | Cuándo                                               | Devolución        |
| ------------- | ---------------------------------------------------- | ----------------- |
| Operador      | Siempre                                              | Completa (`FULL`) |
| Cliente       | Hasta 5 minutos después de confirmado el pago, incl. | Completa (`FULL`) |
| Cliente       | Después                                              | Ninguna (`NONE`)  |

- Los 5 minutos cuentan desde `Payment.confirmedAt`. Un pago confirmado antes de esta versión usa su `updatedAt`.
- El valor de la devolución es lo cobrado en el intento aprobado; sin intento (pagos anteriores a #234), la reserva del pago.

## REQ-CP-003: consulta previa

`GET /services/:id/cancellation` responde `{ refund, refundAmount, refundableUntil }`:

- `refund`: `FULL` o `NONE`.
- `refundAmount`: pesos que se devolverían (0 sin devolución).
- `refundableUntil`: para el cliente, la hora en que vence la devolución; para el operador, `null`.

## REQ-CP-004: cancelar

`POST /services/:id/cancel` con `{ expectedRefund: 'FULL' | 'NONE' }`:

- Si la regla calculada al cancelar difiere de `expectedRefund`, responde 409 `REFUND_CHANGED` con `refund`, `refundAmount` y `refundableUntil` actuales, y no cambia nada.
- Si coincide, el servicio pasa a `CANCELLED` con `cancelledAt` y `cancelledBy` (`CLIENT` u `OPERATOR`) y responde el servicio con `refundCase` (o `null`).
- Con devolución, crea un caso `PENDING` en la misma transacción.
- Sin `expectedRefund` válido, 400.

```gherkin
Escenario: límite exacto de los 5 minutos
  Dado un servicio activo con el pago confirmado a las 10:00:00.000
  Cuando el cliente cancela a las 10:05:00.000 esperando devolución completa
  Entonces el servicio queda cancelado con un caso pendiente
  Pero si cancela a las 10:05:00.001 esperando devolución completa
  Entonces responde 409 REFUND_CHANGED y el servicio sigue activo

Escenario: el operador cancela
  Dado un servicio activo pagado hace una hora
  Cuando el operador asignado cancela esperando devolución completa
  Entonces el servicio queda cancelado por el operador y hay un caso por la reserva
```

## REQ-CP-005: el caso de devolución

- Guarda el pago, el intento aprobado (si existe), el valor, la moneda, el motivo (`OPERATOR_CANCELLED` o `CLIENT_CANCELLED`), el estado (`PENDING` o `DONE`), las fechas y, al cerrarse, quién lo cerró y la nota. No guarda datos bancarios.
- Hay máximo un caso por intento.
- El pago sigue `CONFIRMED` y el intento sigue `APPROVED` mientras el caso esté pendiente.

## REQ-CP-006: concurrencia

- Dos cancelaciones simultáneas: una responde 200 y la otra 409; hay como mucho un caso.
- Cancelar mientras el operador completa: gana una sola acción. Un servicio completado no tiene caso; uno cancelado con devolución tiene exactamente uno.

## REQ-CP-007: después de cancelar

- El servicio cancelado no recibe cotizaciones (409) ni aparece en los cercanos.
- El aviso al cliente cuando cancela el operador queda en el log (`operator_cancelled`, ADR-029). Sin datos personales.
