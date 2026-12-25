# Design — 237: consultar el pago en Wompi al volver y antes de vencer el plazo

**Spec:** `docs/specs/237-consultar-pago-wompi/spec.md`.

## D1 — Configuración (`lib/env.ts`, `paymentFactory.ts`)

`WOMPI_PRIVATE_KEY` entra en `WOMPI_KEYS` con el prefijo `prv_<ambiente>_`. La fábrica la pasa a `WompiPaymentGateway` junto con `returnUrl`, armada con `BETTER_AUTH_URL` sin la barra final más `/payments/return`.

## D2 — Interfaz de pasarela

`PaymentGateway` agrega `findTransactions({ reference, transactionId? }): Promise<PaymentNotice[]>`. El stub devuelve `[]`.

## D3 — `WompiPaymentGateway.findTransactions`

- URL base según el prefijo de la llave privada: `https://sandbox.wompi.co/v1` o `https://production.wompi.co/v1`.
- Con `transactionId`: `GET /transactions/{id}` → `{ data: transacción }`; 404 → `[]`. Sin él: `GET /transactions?reference=…` → `{ data: [transacciones] }`.
- `Authorization: Bearer <llave privada>`, tiempo límite de 5 s. Otro estado HTTP, un tiempo agotado o un cuerpo sin la forma esperada lanzan `PaymentGatewayError` sin la llave ni la respuesta.
- Cada transacción se traduce como el aviso (`APPROVED`, `DECLINED`, `VOIDED`, `ERROR`); `PENDING` y otros estados se omiten, igual que las de otra referencia. Centavos que no son pesos enteros lanzan `PaymentGatewayError`.
- `initPayment` agrega `redirect-url` = `returnUrl/<referencia codificada>`.

## D4 — `services/paymentCheck.ts`

- `claimCheck(reference, minIntervalMs, now)`: en una transacción busca el intento, bloquea su pago (`FOR UPDATE`, ADR-051) y, si el intento no tiene `transactionId`, está `PENDING` o `CLOSED` y `checkedAt` es nulo o anterior a `now - minIntervalMs`, fija `checkedAt = now`. Devuelve si se puede consultar.
- `checkAttempt(reference, { transactionId?, minIntervalMs, gateway, now })`: si `claimCheck` lo permite, llama a `findTransactions` y pasa cada resultado con la misma referencia a `settleNotice`.
- `checkAttempt` aplica primero las transacciones aprobadas.
- `checkOpenAttempts({ clock, gateway, signal })`: lista los intentos de REQ-CW-004 (abiertos y ventana tardía) y los reparte entre `PAYMENT_CHECK_CONCURRENCY` trabajadores; cada consulta lee `clock()` para `checkedAt`. Captura y registra los fallos; con la señal abortada deja de tomar intentos.
- `checkInBackground` y `waitForBackgroundChecks`: la página responde y la consulta sigue en segundo plano; el apagado la espera.

## D5 — Rutas y proceso de fondo

- `GET /payments/return/:reference` en `payments.routes.ts`: valida el `id`, responde la página fija en HTML y después llama a `checkInBackground` con 5 s de intervalo.
- `startPeriodicJob` pasa a cada pasada una señal que `stop()` aborta. `server.ts` agrega el paso `payment-return-checks`.
- `jobs/paymentCheck.job.ts` con `startPeriodicJob` cada 15 s. `startServer` lo arranca solo con Wompi y `server.ts` lo detiene en `steps` antes de cerrar Prisma.

## D6 — Migración

`PaymentAttempt.checkedAt TIMESTAMP(3)` nula. Aditiva.

## Pruebas

- Unitarias (`wompiGateway.test.ts`, `env.test.ts`, `bootstrap.test.ts`): llave privada, `redirect-url`, URL y cabecera de la consulta con `fetch` simulado, traducción, 404, error y tiempo agotado.
- Base de datos (`wompiCheck.lifecycle.test.ts`) con `fetch` simulado: regreso aprobado y rechazado, transacción de otra referencia, límite de consultas, aviso y consulta a la vez, barrido antes del plazo, Wompi caído y liberación a tiempo con devolución posterior.
