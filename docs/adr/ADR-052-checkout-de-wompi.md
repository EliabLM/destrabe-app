# ADR-052: la reserva se paga en el Web Checkout de Wompi

**Fecha:** 26 de diciembre de 2026 (#236)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/wompiGateway.ts`, `backend/src/services/paymentFactory.ts`, `backend/src/services/paymentSettlement.ts`, `backend/src/lib/env.ts`, `backend/src/lib/secrets.ts` y `POST /payments/:id/init` y `/payments/webhook`

## Contexto

ADR-048 eligió Wompi para cobrar la reserva. La app ya abre en el navegador la `redirectUrl` que devuelve iniciar el pago (ADR-034). El aviso de Wompi firma solo las propiedades que nombra en `signature.properties`; la referencia no está entre las que trae su ejemplo publicado.

## Decisión

- **Web Checkout por redirección.** Con `PAYMENT_GATEWAY=wompi`, `POST /payments/:id/init` devuelve `https://checkout.wompi.co/p/` con `public-key`, `currency`, `amount-in-cents` (pesos × 100), `reference` (la del intento, ADR-051), `expiration-time` (`Payment.dueAt` en ISO 8601) y `signature:integrity`. No se envía `redirect-url`: la vuelta y la consulta son de #237.
- **Firma de integridad:** SHA-256 de referencia, centavos, moneda, expiración y secreto de integridad, sin separadores.
- **Firma del aviso:** SHA-256 de los valores de `signature.properties`, en su orden y leídos dentro de `data`, más `timestamp` y el secreto de eventos. Se compara en minúsculas y en tiempo constante con `sameSecret`, que pasó a `lib/secrets.ts` (ADR-020). Una propiedad ausente, una firma distinta o una lista que no cubra `transaction.id`, `transaction.status` y `transaction.amount_in_cents` responden 401 (`UNAUTHORIZED` en la respuesta); un cuerpo sin la forma de un evento, 400.
- **Estados:** `APPROVED` aprueba; `DECLINED`, `VOIDED` y `ERROR` rechazan; `PENDING` y los eventos que no son `transaction.updated` responden 200 `ignored`. Los centavos se pasan a pesos; si no son pesos enteros, 400.
- **Una transacción, un intento.** Como la referencia puede no ir firmada, un aviso cuyo `transactionId` ya está en otro intento responde 409 `TRANSACTION_REUSED`, no cambia nada y deja `payment_transaction_reused` en el log. La fila `<referencia>:<transacción>` de ADR-051 no cuenta como otro intento.
- **Configuración.** `PAYMENT_GATEWAY` acepta `stub` (por defecto) y `wompi`. Con `wompi`, `WOMPI_PUBLIC_KEY`, `WOMPI_INTEGRITY_SECRET` y `WOMPI_EVENTS_SECRET` son obligatorias y sus prefijos deben ser del mismo ambiente: `pub_test_`, `test_integrity_`, `test_events_` (sandbox) o `pub_prod_`, `prod_integrity_`, `prod_events_` (producción). Si no, el backend no arranca; el error nombra la variable, no su valor. El ambiente sale de las llaves, porque la dirección del checkout es la misma en los dos. `PAYMENT_WEBHOOK_TOKEN` solo se exige con el stub.
- Con Wompi activo, simular un pago responde 404 (la comprobación ya existía en `payments.routes.ts`).

## Consecuencias

- Las pruebas usan llaves inventadas y los ejemplos publicados por Wompi. El ejemplo de integridad sin expiración da el hash publicado. El del aviso no: el SHA-256 de su cadena publicada no es el `checksum` que publica la página, así que la prueba compara con el hash de esa cadena, calculado aparte.
- Dos avisos con la misma transacción y referencias de pagos distintos que lleguen a la vez toman cerrojos distintos y pueden no verse entre sí. La consulta a Wompi de #237 es la que confirma el dato de la transacción.
- Un aviso con referencia desconocida responde 404 y Wompi lo reintenta (ADR-051).
- Cambiar de sandbox a producción solo cambia las tres llaves. Activar dinero real sigue fuera de #227.

## Alternativas descartadas

- El widget de Wompi: necesita una página propia que lo cargue.
- Una variable aparte para el ambiente: podría contradecir las llaves.
- Exigir que la firma cubra `transaction.reference`: el ejemplo de Wompi no la incluye y se rechazarían avisos legítimos.
