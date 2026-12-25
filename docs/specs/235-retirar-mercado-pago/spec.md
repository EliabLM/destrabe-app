# Spec — 235: retirar el código de Mercado Pago

**Issue:** #235 (padre #227). Lo bloquea para seguir #236 (pasarela Wompi).

## Qué cambia

Mercado Pago no funciona con pagos reales y se retira. El pago simulado (`stub`) no cambia. La interfaz `PaymentGateway` y la fábrica `getPaymentGateway` quedan como punto de entrada para la próxima pasarela.

## REQ-MP-001: la configuración solo conoce el stub

- `PAYMENT_GATEWAY` acepta solo `stub`. Cualquier otro valor, incluido `mercadopago`, falla al leer el entorno.
- `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_WEBHOOK_URL` y `MP_SANDBOX` ya no existen en `env`.
- `getPaymentGateway('mercadopago')` lanza `Unknown payment gateway`.

```gherkin
Escenario: la pasarela retirada se rechaza
  Dado PAYMENT_GATEWAY=mercadopago
  Cuando se lee el entorno
  Entonces falla

Escenario: el stub no pide credenciales
  Dado PAYMENT_GATEWAY=stub en producción
  Cuando se lee el entorno
  Entonces carga sin variables de pasarela
```

## REQ-MP-002: las columnas `mpPaymentId` y `mpAccountId` dejan de usarse

Quedan en el esquema y en la base, sin migración. Ningún código las lee. `mpPaymentId` ya no se escribe; `mpAccountId` solo se pone en `null` al borrar la cuenta (ADR-026).

```gherkin
Escenario: iniciar un pago no escribe la referencia
  Dado un pago PENDING del cliente dueño
  Cuando pide POST /payments/:id/init
  Entonces responde gatewayPaymentId y simulated: true
  Y no actualiza el pago

Escenario: cerrar o reabrir un pago no toca la referencia
  Cuando un webhook confirma o rechaza, o se reintenta un pago FAILED
  Entonces solo cambia status
```

## REQ-MP-003: el error de pasarela es genérico

`MercadoPagoError` (`MERCADOPAGO_ERROR`) pasa a `PaymentGatewayError` (`PAYMENT_GATEWAY_ERROR`), 502, para que la próxima pasarela lo use. La app muestra «No pudimos comunicarnos con la pasarela de pagos. Inténtelo en unos minutos.»

## REQ-MP-004: la app no nombra a Mercado Pago

Los textos de Pago hablan de «la pasarela de pagos». El flujo (abrir el pago en el navegador, verificar cada 3 segundos) no cambia (ADR-034).

## Fuera de alcance

- La pasarela Wompi (#236) y confirmar solo al pagar la reserva (#231).
- Los documentos históricos (`proposals`, `specs`, `designs`, `tasks` de cambios anteriores) conservan lo que se decidió entonces.
