# Design — 231: confirmar el servicio solo cuando se paga la reserva

**Spec:** `docs/specs/231-confirmar-con-reserva/spec.md`.

## D1 — Estado y transiciones en un solo lugar

`ServiceStatus.AWAITING_PAYMENT` en `shared/src/types/service.ts` y en `schema.prisma`, entre `QUOTED` y `ACTIVE`.

`serviceMachine.ts`:

| Desde              | Hacia              | Quién              |
| ------------------ | ------------------ | ------------------ |
| `PENDING`          | `QUOTED`           | `system`           |
| `PENDING`/`QUOTED` | `CANCELLED`        | `CLIENT`, `system` |
| `QUOTED`           | `AWAITING_PAYMENT` | `system`           |
| `AWAITING_PAYMENT` | `ACTIVE`           | `system`           |
| `AWAITING_PAYMENT` | `CANCELLED`        | `CLIENT`           |
| `ACTIVE`           | `COMPLETED`        | `OPERATOR`         |

Sale `ACTIVE → CANCELLED`. Nueva `moveService(db, { id, from, to, actor, where?, data? })`: llama a `assertTransition` y escribe con `updateMany` y el estado de origen en el `where`. Devuelve si cambió la fila. La usan aceptar, confirmar, cancelar y completar. El barrido (SQL) y `PENDING → QUOTED` (bajo `FOR UPDATE`) siguen como están.

## D2 — Confirmar el pago

`settlePendingPayment(paymentId, status)`:

- `FAILED`: igual que hoy, solo el pago.
- `CONFIRMED`: una transacción que bloquea las cuentas del cliente y del operador (`lockQuoteAccounts`, ADR-026), pasa el pago `PENDING → CONFIRMED` y el servicio `AWAITING_PAYMENT → ACTIVE` con `moveService`. Si el pago ya no estaba `PENDING` devuelve `false` (409 `ALREADY_PROCESSED` en la ruta). Si el servicio ya no estaba por confirmar lanza `ConflictError` y la transacción se revierte.

Orden de bloqueos: cuentas, pago, servicio. Cancelar toma pago y servicio, en ese orden. Ninguno toma un bloqueo que el otro tome antes en orden inverso.

## D3 — Cancelar antes de pagar

En `PATCH /services/:id/status`, `AWAITING_PAYMENT → CANCELLED` va en una transacción: `payment.updateMany({ serviceId, status in [PENDING, FAILED] } → FAILED)` y luego `moveService`. Si `moveService` no cambia la fila, 409. El operador asignado recibe 403 para todo destino distinto de `COMPLETED`, como hoy. Se borra la rama de `ACTIVE → CANCELLED` y el uso de `reintentoPago` en esta ruta.

## D4 — Reintentar

`POST /payments/:id/retry` sin `requireFeature`. `reopenFailedPayment` va en una transacción: bloquea el pago (`FOR UPDATE`), lee el estado del servicio y reabre el pago solo si sigue `FAILED` y el servicio `AWAITING_PAYMENT`. Así se ordena con la cancelación sobre la misma fila.

## D5 — Cobrar la reserva

`PaymentGateway.initPayment({ id, amount })` recibe solo el valor a cobrar. La ruta le pasa `payment.commission` y responde `{ gatewayPaymentId, redirectUrl?, simulated?, amount }`.

## D6 — Eliminar la cuenta

`deleteAccount` cuenta los servicios `ACTIVE` y `AWAITING_PAYMENT` del cliente y del operador. El mensaje de `ActiveServiceError` nombra los dos.

## D7 — Migraciones

Dos carpetas, porque Postgres no deja usar un valor de enum en la misma transacción que lo crea:

1. `20261225120000_service_awaiting_payment`: `ALTER TYPE "ServiceStatus" ADD VALUE 'AWAITING_PAYMENT' BEFORE 'ACTIVE'`.
2. `20261225120100_unpaid_active_to_awaiting_payment`: `UPDATE` de los `ACTIVE` sin pago `CONFIRMED`.

## D8 — Flag `reintentoPago`

Se queda en `shared/src/featureFlags.ts` porque producción lo tiene en `FEATURE_FLAGS` y un nombre desconocido deja un aviso en el log cada vez que se lee la configuración. El backend ya no lo lee. Retirarlo es un cambio aparte.

## D9 — App

- `status.ts`: `AWAITING_PAYMENT` → «Por confirmar», `warning`.
- `paymentFlow.paymentTarget`: exige `AWAITING_PAYMENT` y pago `PENDING`.
- `ServiceDetailScreen`: consulta periódica también por confirmar; «Ir a pagar» con `payment.commission`; botón y diálogo de cancelar también por confirmar.
- `PaymentScreen`: muestra la reserva (`commission`); el rechazo se reconoce con `AWAITING_PAYMENT`.
- La pestaña Activo del operador sigue pidiendo `status=ACTIVE`: ve el servicio cuando se paga. La espera del operador es de #239.

## Pruebas

- Unitarias con Prisma simulado: máquina de estados, aceptar, confirmar, cancelar, reintentar, init y borrado de cuenta.
- Base de datos: recorrido completo (aceptar, rechazar, reintentar, aprobar, completar), PATCH a `ACTIVE`, carrera de cancelación y confirmación con `holdRow`/`race`, cuenta bloqueada y la migración con datos previos.
- App: pantallas de detalle y pago con la red simulada (ADR-039).
