# Propuesta — 236: pagar la reserva en el checkout de Wompi

**Issue:** #236 · **Spec padre:** #227 · **Rama:** `feature/236-checkout-wompi`

## Por qué

La única pasarela es la simulada. Para cobrar la reserva de verdad, el cliente debe pagar en el Web Checkout de Wompi y el backend debe confirmar el servicio cuando Wompi avise que el pago se aprobó (ADR-048).

## Qué cambia

- `PAYMENT_GATEWAY` admite `wompi`. El valor por defecto sigue siendo `stub`, y producción no cambia.
- Con Wompi activo, iniciar el pago devuelve la dirección del checkout con la firma de integridad, el valor en centavos, la referencia del intento y la expiración igual a la hora límite.
- El aviso de Wompi se valida con la lista de propiedades firmadas que trae cada evento. Aprobado confirma; rechazado, anulado o con error permite otro intento.
- Las llaves van en tres variables de entorno validadas al arrancar. Faltar una, o mezclar llaves de sandbox y producción, impide arrancar. El ambiente sale del prefijo de las llaves.
- Simular un pago con Wompi activo sigue respondiendo 404.
- El log `payment_unknown_reference` agrega el valor y la moneda del aviso.

## Alternativas descartadas

- El widget de Wompi: necesita una página web propia; el Web Checkout se abre directo desde la app.
- Una variable aparte para el ambiente: podría contradecir las llaves. El prefijo ya lo dice.

## Fuera de alcance

Consultar la transacción en Wompi al volver y antes de vencer el plazo (#237), la dirección de regreso del checkout (#237), las pantallas (#238, #239) y la prueba en el sandbox real (#242).

## Rollback

Sin migración. Volver a `PAYMENT_GATEWAY=stub` o a la imagen anterior. Un pago aprobado en Wompi después de volver al stub responde 401 en el webhook y Wompi lo reintenta; hay que buscarlo en el panel de Wompi.
