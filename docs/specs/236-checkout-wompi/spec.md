# Spec — 236: pagar la reserva en el checkout de Wompi

**Basado en:** `docs/proposals/236-checkout-wompi/proposal.md` · **Capability:** `payment-lifecycle` (modificada)

## REQ-WC-001: configuración

- `PAYMENT_GATEWAY` acepta `stub` (por defecto) y `wompi`.
- Con `wompi`, `WOMPI_PUBLIC_KEY`, `WOMPI_INTEGRITY_SECRET` y `WOMPI_EVENTS_SECRET` son obligatorias. Si falta una, o sus prefijos no son todos de sandbox (`pub_test_`, `test_integrity_`, `test_events_`) o todos de producción (`pub_prod_`, `prod_integrity_`, `prod_events_`), el backend no arranca. El error nombra la variable, nunca su valor.
- `PAYMENT_WEBHOOK_TOKEN` solo es obligatoria con `stub`.
- Las llaves se recortan y se usan recortadas.
- Al arrancar, el log registra `payment_gateway` con la pasarela y, con Wompi, el ambiente (`sandbox` o `production`), nunca las llaves.

## REQ-WC-002: dirección de pago

`POST /payments/:id/init` con Wompi responde `redirectUrl` igual a `https://checkout.wompi.co/p/` con:

| Parámetro             | Valor                                                         |
| --------------------- | ------------------------------------------------------------- |
| `public-key`          | `WOMPI_PUBLIC_KEY`                                            |
| `currency`            | `COP`                                                         |
| `amount-in-cents`     | valor del intento × 100                                       |
| `reference`           | referencia del intento                                        |
| `expiration-time`     | `Payment.dueAt` en ISO 8601 UTC                               |
| `signature:integrity` | SHA-256 de referencia, centavos, moneda, expiración y secreto |

La respuesta no trae `simulated`. Ningún secreto sale en la respuesta.

## REQ-WC-003: aviso de Wompi

- La firma es el SHA-256 de los valores de `signature.properties`, tomados de `data`, más `timestamp` y el secreto de eventos. Se compara sin distinguir mayúsculas y en tiempo constante (ADR-020).
- Firma distinta, propiedad ausente o sin `signature`: 401 y nada cambia. Cuerpo sin la forma de un evento: 400.
- `signature.properties` debe ser exactamente `transaction.id`, `transaction.status` y `transaction.amount_in_cents`, en ese orden, sin repetidos ni de más; si no, 401 sin calcular la firma.
- Un valor firmado de más de 255 caracteres: 400.
- `transaction.updated` con `APPROVED` se entrega como aprobado; con `DECLINED`, `VOIDED` o `ERROR`, como rechazado. `PENDING` y otros eventos responden 200 `{ status: "ignored" }`.
- El valor se convierte de centavos a pesos. Centavos que no sean pesos enteros: 400.
- Una transacción ya registrada en otro intento no cambia el intento nuevo: 409 `TRANSACTION_REUSED`.
- Un rechazo (`DECLINED`, `VOIDED`, `ERROR`) de la transacción que ya cobró un intento no cambia nada y deja `payment_voided_after_approval` en el log.

```gherkin
Escenario: pago aprobado
  Dado un servicio por confirmar con un intento abierto de $20.000
  Cuando Wompi avisa APPROVED con 2000000 centavos y firma válida
  Entonces el servicio queda activo y el pago confirmado

Escenario: pago rechazado y otro intento
  Dado un intento abierto
  Cuando Wompi avisa DECLINED con firma válida
  Entonces el pago queda FAILED y el cliente puede reintentar con otra referencia

Escenario: valores movidos entre propiedades
  Dado un aviso firmado con transaction.id "15113-1766762000-00001"
  Cuando se reenvía con data.p "15113-", transaction.id "1766762000-00001" y la propiedad "p" al inicio de la lista
  Entonces responde 401 aunque la cadena firmada sea la misma

Escenario: firma inválida
  Cuando llega un aviso APPROVED con otra firma
  Entonces responde 401 y el servicio sigue por confirmar
```

## REQ-WC-004: pago simulado

Con Wompi activo, `POST /payments/:id/simulate` responde 404. Con `stub`, nada cambia.

## REQ-WC-005: log

`payment_unknown_reference` registra `reference`, `transactionId`, `status`, `amount` y `currency`.
