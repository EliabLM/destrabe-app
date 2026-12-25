# Design — 233: liberar al operador si la reserva no se paga en 10 minutos

**Spec:** `docs/specs/233-liberar-operador/spec.md`.

## D1 — La hora límite vive en el pago

`Payment.dueAt DateTime?`. Hay un pago por servicio y la hora límite es la de pagarlo. El detalle del operador por confirmar de #232 responde la vista previa más `payment`, así que la hora llega sin tocar la lista de campos de `toOperatorPreview` (ADR-021). La lista del operador no cambia: su esquema es estricto.

La duración es la constante `PAYMENT_DEADLINE_MINUTES = 10` en `backend/src/services/serviceRelease.ts`. El backend calcula la hora con `Date`, no con `NOW()` de Postgres, para que las pruebas controlen el reloj (ADR-041).

## D2 — Transiciones

| Desde              | Hacia     | Quién                |
| ------------------ | --------- | -------------------- |
| `AWAITING_PAYMENT` | `QUOTED`  | `OPERATOR`, `system` |
| `AWAITING_PAYMENT` | `PENDING` | `OPERATOR`, `system` |

`PATCH /services/:id/status` sigue sin dejarle al operador otro destino que `COMPLETED`, y el cliente no tiene estas transiciones.

## D3 — `releaseUnpaidService`

`releaseUnpaidService(serviceId, { actor, now, dueOnly?, operatorProfileId? })` en `serviceRelease.ts`, en una transacción:

1. Bloquea el pago del servicio (`FOR UPDATE`). Sin pago, o con el pago `CONFIRMED` o `REFUNDED`, no hace nada. Con `dueOnly`, tampoco si `dueAt` es posterior a `now`.
2. Lee el servicio. Si no está `AWAITING_PAYMENT` o, con `operatorProfileId`, el operador no es el asignado, no hace nada.
3. Cuenta las cotizaciones de otros operadores y elige `QUOTED` o `PENDING`.
4. `moveService` desde `AWAITING_PAYMENT`, con `assignedOperatorProfileId` y `acceptedQuoteId` nulos y `expiresAt` renovado.
5. Pasa el pago a `FAILED` y borra la cotización del operador liberado.

Devuelve `{ status, clientProfileId }` o `null`.

Orden de bloqueos: pago y luego servicio, como cancelar (ADR-023). Confirmar toma cuentas, pago y servicio; aceptar toma cuentas, servicio y pago, pero solo desde `QUOTED`, cuando liberar ya no avanza al servicio. No hay ciclo.

## D4 — Barrido

`releaseOverdueServices(now = new Date())` en `serviceExpiry.job.ts` busca los servicios `AWAITING_PAYMENT` con el pago `PENDING` o `FAILED` y `dueAt` vencido o vacío, y llama a `releaseUnpaidService` con `dueOnly` para cada uno. No necesita el cerrojo de asesoría: cada liberación exige el estado de origen y dos réplicas no liberan dos veces. Avisa al cliente con `payment_expired`.

`startServiceExpirySweeper` corre por defecto `sweepServices`: primero libera y luego vence solicitudes, así una solicitud liberada no se cancela con el `expiresAt` viejo.

## D5 — Retirarse

`POST /services/:id/withdraw` en `services.routes.ts`, `requireRole(OPERATOR)`. 404 si no existe o el operador no es el asignado; 409 si el servicio no está por confirmar o la liberación no cambió nada.

## D6 — Aceptar otra vez

`tx.payment.upsert` por `serviceId`: crea el pago o lo reabre con `status: PENDING`, los importes nuevos y `dueAt` nuevo. Solo llega aquí un servicio `QUOTED`, cuyo pago, si existe, quedó `FAILED` al liberarlo.

## D7 — Confirmar y reintentar

- `settlePendingPayment(id, 'CONFIRMED')` exige `dueAt > now` en el mismo `updateMany` que exige `PENDING`. Si no cambia, devuelve `false`.
- La simulación, cuando no se confirma y el pago está vencido, responde 409 `PAYMENT_EXPIRED` (`PaymentExpiredError`).
- `reopenFailedPayment` no reabre un pago vencido.
- El webhook no cambia: responde el estado guardado.

## D8 — Migración

`20261226120000_payment_due_at`: `ALTER TABLE "Payment" ADD COLUMN "dueAt" TIMESTAMP(3)` y un `UPDATE` que da `NOW() + 10 minutos` a los pagos abiertos de servicios por confirmar.

## Pruebas

- Unitarias: máquina de estados, `settlePendingPayment` con la hora límite y el barrido.
- Base de datos (`liberar.lifecycle.test.ts`): hora límite en el detalle, barrido con y sin otras cotizaciones, cercanos, retiro y sus 404/409, volver a cotizar y aceptar con importes nuevos, confirmar con el reloj vencido, carreras de pago contra barrido y contra retiro con `holdRow`/`race` en los dos órdenes, y la migración.
