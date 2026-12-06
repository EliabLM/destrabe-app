# Spec — 23: transiciones de estado atómicas (DCC-16)

**Issue:** #23 · **Hallazgo:** DES-A15 · **Capabilities:** `service-lifecycle`, `quote-lifecycle` y `payment-lifecycle` (modificadas)

## Qué falla

Tras #57 (barrido de expiración), #59 (cotizar con `FOR UPDATE`, aceptar con `updateMany` condicionado) y #81 (cancelar un `ACTIVE`) quedan estos huecos:

1. **PATCH de estado.** `PENDING|QUOTED → CANCELLED` (cliente) y `ACTIVE → COMPLETED` (operador) leen el estado y luego escriben solo por `id`. Si el cliente cancela un `QUOTED` mientras otra petición acepta una cotización, el servicio puede quedar `CANCELLED` con cotización aceptada y pago `PENDING`.
2. **Vencido sin barrer.** Cotizar y aceptar no miran `expiresAt`: durante los hasta 60 s entre el vencimiento y el barrido se puede cotizar o aceptar un servicio vencido.
3. **Cancelar `ACTIVE` contra confirmar el pago.** La cancelación cambia primero el servicio (condición «pago no `CONFIRMED`») y después el pago. Una confirmación que entra entre las dos escrituras deja el servicio `CANCELLED` con pago `CONFIRMED`.

## Comportamiento esperado

- **REQ-TA-001.** Toda transición de servicio escribe con `updateMany({ where: { id, status: <origen>, … } })` y comprueba `count`; 0 → 409 `INVALID_TRANSITION` sin cambiar nada. `ACTIVE → COMPLETED` condiciona además el pago `CONFIRMED` (409 `PAYMENT_PENDING` si no lo está).
- **REQ-TA-002.** Cotizar y aceptar exigen `expiresAt > ahora` dentro de la transacción. Vencido pero aún `PENDING`/`QUOTED` → 409 `SERVICE_EXPIRED` y el estado no cambia.
- **REQ-TA-003.** Al cancelar un `ACTIVE`, el pago `PENDING` pasa a `FAILED` antes de tocar el servicio, en la misma transacción: la fila del pago queda bloqueada y la confirmación concurrente no puede colarse. Si el pago llegó a `CONFIRMED` primero, la cancelación responde 409.
- **REQ-TA-004.** La confirmación de pago (webhook y simulación) ya escribe con `status: PENDING` en el `where` (#16); se cubre con pruebas de concurrencia.

```gherkin
Escenario: dos aceptaciones simultáneas de cotizaciones distintas
  Dado un servicio QUOTED con dos cotizaciones
  Cuando el dueño acepta las dos a la vez
  Entonces una responde 200 y la otra 409
  Y hay un solo pago

Escenario: expiración y aceptación simultáneas
  Dado un servicio QUOTED vencido
  Cuando corren a la vez el barrido y la aceptación
  Entonces el servicio no queda CANCELLED con cotización aceptada ni pago

Escenario: aceptar o cotizar un servicio vencido sin barrer → 409 SERVICE_EXPIRED

Escenario: cancelar y aceptar a la vez
  Entonces el servicio no queda CANCELLED con cotización aceptada

Escenario: dos confirmaciones de pago simultáneas
  Entonces una sola cambia el estado (la otra 409 en simulate; idempotente en webhook)

Escenario: cancelar un ACTIVE y confirmar su pago a la vez
  Entonces nunca queda CANCELLED con pago CONFIRMED
```

## Pruebas

Unitarias con Prisma simulado (forma de la escritura, `count = 0` → 409) y de concurrencia con BD real y `Promise.all` en `__tests__/db/` (necesitan PostGIS: corren en el job «Contratos DB» de la CI).

Fuera de alcance: bloqueos distribuidos y colas.
