# ADR-049: Mercado Pago se retira y las columnas `mp*` quedan sin uso

**Fecha:** 25 de diciembre de 2026 (#235, del spec #227)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/paymentGateway.ts`, `backend/src/services/paymentFactory.ts`, `backend/src/lib/env.ts` y las columnas `Payment.mpPaymentId` y `OperatorProfile.mpAccountId` de `backend/prisma/schema.prisma`

## Contexto

La integración con Mercado Pago no sirve con pagos reales. El [ADR-048](./ADR-048-solo-la-reserva-por-la-app.md) reemplaza a Mercado Pago por Wompi y cobra solo la reserva. La pasarela nueva se construye en #236.

## Decisión

- **Se borra el código de Mercado Pago:** la pasarela, su SDK, sus variables `MP_*` y su prueba. `PAYMENT_GATEWAY` acepta solo `stub`; otro valor impide arrancar.
- **La interfaz `PaymentGateway` y la fábrica `getPaymentGateway` se quedan.** La pasarela nueva se suma a ellas. El error 502 de la pasarela se llama `PaymentGatewayError` (`PAYMENT_GATEWAY_ERROR`).
- **Las columnas `Payment.mpPaymentId` y `OperatorProfile.mpAccountId` no se borran.** Ningún código lee `mpPaymentId` ni `mpAccountId`. La única escritura que queda es la que pone `mpAccountId` en `null` al borrar la cuenta (`accountDeletion.ts`, ADR-026), para que un valor viejo no sobreviva a la anonimización. El esquema las conserva y no hay migración, porque las migraciones solo suman (AGENTS.md).
- **`POST /payments/:id/init` ya no guarda la referencia de la pasarela.** Solo la devuelve.

## Consecuencias

- Quien tenga `PAYMENT_GATEWAY=mercadopago` o variables `MP_*` en su entorno debe quitarlas: la primera falla al arrancar y las otras se ignoran.
- Los pagos ya creados conservan su `mpPaymentId`, y la respuesta de `init` ya no depende de él.
- Si #236 necesita guardar la referencia del cobro, agrega una columna propia; no reutiliza `mpPaymentId`. Borrar las columnas sin uso es un cambio aparte, en dos despliegues.
- Los documentos de cambios anteriores (`proposals`, `specs`, `designs`, `tasks`) conservan lo que se decidió con Mercado Pago.
