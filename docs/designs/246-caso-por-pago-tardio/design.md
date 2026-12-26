# Design — 246: abrir un caso por cada pago tardío o doble

**Spec:** `docs/specs/246-caso-por-pago-tardio/spec.md`.

## D1 — Esquema

`RefundCaseReason` suma `DUPLICATE`, `AMOUNT_MISMATCH`, `SERVICE_CHANGED` y `LATE`, los mismos nombres de `RefundReason`. La migración solo agrega los valores: Postgres no deja usarlos en la transacción que los crea.

## D2 — Módulo `refundCases.ts`

- `openAttemptRefundCase(tx, attempt)`: crea el caso de un intento `REFUND_PENDING`.
- `openMissingRefundCases()`: un `INSERT … SELECT` de los intentos `REFUND_PENDING` sin caso, con `ON CONFLICT ("attemptId") DO NOTHING`. `createdAt` es el `updatedAt` del intento.
- `owedRefundWhere`: filtro de pagos con un caso `PENDING` o un intento `REFUND_PENDING` sin caso.
- `listRefundCases(userId, …)`: lista paginada con el cursor de `listCursor.ts`.

## D3 — Dónde se abre

- `applyNotice` y `recordExtraCharge` son los dos lugares que escriben `REFUND_PENDING`. Ambos abren el caso con la fila del pago bloqueada.
- `sweepServices` llama a `openMissingRefundCases` después de liberar y vencer, para que un fallo aquí no retrase la liberación de operadores: corre al arrancar y cada `SERVICE_EXPIRY_SWEEP_SECONDS`.

## D4 — Bloqueos (ADR-026)

- `lockPayment` bloqueaba las cuentas solo con operador asignado. Un cobro tardío suele llegar con el servicio ya liberado, sin operador: ahora bloquea también la cuenta del cliente (`FOR SHARE`) antes del pago.
- El borrado toma su fila (`FOR UPDATE`) y luego busca devoluciones. No bloquea el pago.
- El barrido no bloquea cuentas: el borrado cuenta también los intentos sin caso, en la misma consulta.

## D5 — API y app

- `GET /api/me/refund-cases` en `me.routes.ts`, con `requireAuth` y sin exigir el rol `CLIENT`: quien pasó a operador conserva sus casos.
- `PendingRefundError` (409 `PENDING_REFUND`) en `accountDeletion.ts`.
- `AccountScreen` elige el texto del diálogo según el `code` del 409.

## Pruebas

- Base de datos (`casoPagoTardio.lifecycle.test.ts`): cada motivo, aviso repetido, cobros simultáneos, cobros anteriores, borrado (pendiente, hecho, sin caso, operador, cancelación de #243), carrera del borrado con el cobro y lista propia.
- Unitarias: borrado, `settleNotice` y ruta de la lista. Pantalla: el diálogo de `PENDING_REFUND`.
