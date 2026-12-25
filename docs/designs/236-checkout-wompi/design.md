# Design — 236: pagar la reserva en el checkout de Wompi

**Spec:** `docs/specs/236-checkout-wompi/spec.md`.

## D1 — Configuración (`lib/env.ts`)

`PAYMENT_GATEWAY: z.enum(['stub', 'wompi'])`. Después de `parse`, si es `wompi`, se exigen las tres llaves y el mismo ambiente en sus prefijos; los errores solo nombran la variable. El token del stub se exige fuera de pruebas solo con `stub`.

## D2 — `services/wompiGateway.ts`

- `integritySignature({ reference, amountInCents, currency, expirationTime }, secret)`.
- `eventChecksum(event, secret)`: lee cada propiedad con su ruta dentro de `data`.
- `WompiPaymentGateway` implementa `PaymentGateway` con la configuración en el constructor. `initPayment` arma la dirección con `URLSearchParams`; `processWebhook` valida la forma con Zod, la firma y traduce el estado.

`PaymentCharge` agrega `expiresAt`. `openPaymentAttempt` devuelve el intento y la hora límite del pago bloqueado. `sameSecret` pasa a `lib/secrets.ts` para que lo usen las dos pasarelas.

## D3 — Fábrica

`getPaymentGateway()` crea `WompiPaymentGateway` con las llaves de `env` cuando `PAYMENT_GATEWAY` es `wompi`.

## D4 — Transacción repetida

`settleNotice`, con el pago bloqueado, busca otro intento con el mismo `transactionId` (sin contar las filas `<referencia>:<transacción>` del mismo intento). Si existe, lanza `ConflictError` `TRANSACTION_REUSED` y lo registra como `payment_transaction_reused`. Las propiedades firmadas por defecto no incluyen la referencia, así que una transacción firmada podría reenviarse con otra referencia.

## Pruebas

- Unitarias: firmas con los ejemplos publicados por Wompi, dirección, traducción de estados, firma inválida, propiedades firmadas incompletas, variables de entorno y fábrica.
- Base de datos (`wompi.lifecycle.test.ts`): iniciar, aprobar, rechazar y reintentar, firma inválida, simular con 404 y transacción repetida.
