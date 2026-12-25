# Design — 234: guardar cada intento de pago y marcar los pagos tardíos o dobles

**Spec:** `docs/specs/234-intentos-de-pago/spec.md`.

## D1 — Tabla `PaymentAttempt`

`paymentId` (`onDelete: Restrict`), `reference @unique`, `amount`, `currency`, `status`, `transactionId?`, `receivedAmount?`, `receivedCurrency?`, `refundReason?`, `createdAt` y `updatedAt`. Enums `PaymentAttemptStatus` y `RefundReason`. Migración `20261226180000_payment_attempt`, sin copiar los pagos anteriores: no hubo intentos que registrar.

## D2 — Módulos

- `paymentAttempts.ts`: `reuseOrCreateAttempt(tx, payment)` y `closeOpenAttempts(tx, paymentId)`. Quien los llama ya bloqueó el pago.
- `paymentSettlement.ts`: `openPaymentAttempt` (init), `settleNotice` (webhook), `settleSimulatedPayment` (simulación) y `reopenFailedPayment` (sin cambios). Reemplazan a `settlePendingPayment`.

## D3 — Orden de bloqueos

Cuentas (`FOR SHARE`), pago (`FOR UPDATE`), servicio, como en ADR-023. Todo cambio de un intento va con la fila del pago bloqueada, así dos avisos simultáneos se ordenan. Si una cuenta ya se eliminó, el cobro no confirma, pero tampoco se pierde: queda pendiente de devolución.

## D4 — `settleNotice`

1. Busca el intento por referencia. Sin intento, devuelve `null` (404).
2. Bloquea y vuelve a leer el intento.
3. Rechazo: solo cambia un intento abierto.
4. Aprobación de un intento ya cobrado (`APPROVED` o `REFUND_PENDING`): con la misma transacción no hace nada; con otra, crea una fila `REFUND_PENDING` con referencia `<referencia>:<transacción>`, que por ser única tampoco se repite.
5. Aprobación de los demás: confirma o marca la devolución con su motivo.

El log se escribe después de guardar.

## D5 — Interfaz de la pasarela

`initPayment({ reference, amount, currency })` y `processWebhook` devuelve el aviso (`PaymentNotice`) o `{ status: 'ignored' }`. El stub valida el cuerpo con `webhookEventSchema` de `shared`. Los valores van en pesos; una pasarela que use centavos los convierte antes.

## D6 — Simulación

Abre y cierra el intento en una transacción. Con dos transacciones, un barrido podría colarse en medio.

## Pruebas

- Base de datos (`intentos.lifecycle.test.ts`): reutilización, valor fijo, coincidencia, los cuatro motivos, aviso repetido, dos avisos simultáneos, segunda transacción y referencia desconocida.
- Unitarias: pasarela stub, rutas y orden de bloqueos.
