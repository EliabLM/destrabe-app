# Design — 81: reintentar el pago o cancelar tras un rechazo

**Spec:** `docs/specs/81-reintentar-pago/spec.md`. Sin migración Prisma.

## D1 — Reabrir el pago

`reopenFailedPayment(id)` en `services/paymentSettlement.ts`: `updateMany({ where: { id, status: 'FAILED' }, data: { status: 'PENDING', mpPaymentId: null } })`, devuelve `true` si cambió una fila. Mismo patrón que `settlePendingPayment`.

## D2 — Ruta `retry`

En `payments.routes.ts`: `requireAuth → requireFeature('reintentoPago')` (sin `requireRole`: el operador recibe 404 por la comprobación de dueño), busca el pago con su cliente, 404 si no es del dueño, 409 si no está `FAILED`, luego `reopenFailedPayment` (409 si devuelve `false`; exige también el servicio `ACTIVE` en la escritura). Al cancelar, el servicio y el pago `PENDING` (a `FAILED`) cambian en un `prisma.$transaction`.

## D3 — Cancelar un servicio ACTIVE

- `serviceMachine`: `ACTIVE → CANCELLED` permitido a `CLIENT` y `OPERATOR`.
- `services.routes.ts` (PATCH status): el operador asignado puede pedir `CANCELLED`; el cliente no dueño recibe 404 en esta transición. Si el origen es `ACTIVE` y el destino `CANCELLED`: flag apagado → `ConflictError`; pago `CONFIRMED` → `ConflictError`; escritura con `updateMany({ where: { id, status: 'ACTIVE', payment: { isNot: { status: 'CONFIRMED' } } } })` y 409 si `count` es 0.

## D4 — Flag

`reintentoPago` en `shared/src/featureFlags.ts` y en el runbook de flags.

## Pruebas

Unitarias con Prisma simulado (`payments.retry.routes.test.ts`, `services.cancelActive.routes.test.ts`, `serviceMachine.test.ts`) y de BD (`db/payments.retry.test.ts`) con el flujo completo.
