# Design — 238: pantallas del cliente para pagar la reserva

**Spec:** `docs/specs/238-pagar-reserva-cliente/spec.md`. Pantallas aprobadas: C60 a C74.

## D1 — Backend

- `quotes.routes.ts`: el dueño recibe `calculateCommission(amount, tasa)` en cada cotización.
- `services.routes.ts`: la lista lee `payment.dueAt` y lo publica como `paymentDueAt`. El detalle del dueño consulta los intentos `REFUND_PENDING` en una lectura aparte, que la rama del operador no ejecuta.
- `serviceAccess.ts`: `toClientRefund(attempts, dueAt)`. `late` compara la fecha del cobro con la hora límite, sin mirar el motivo: después del barrido se guarda `SERVICE_CHANGED`, y `LATE` también cubre un intento rechazado que se aprueba con el plazo vigente.
- `PAYMENT_DEADLINE_MINUTES` pasa a `shared`: la app la usa en el texto y en la barra.

## D2 — Hora del servidor

`lib/serverClock.ts` guarda la diferencia entre la cabecera `Date` y el reloj del teléfono. Ignora cambios de menos de 2 segundos para que la cuenta no salte. Sin cabecera usa el reloj del teléfono.

## D3 — Cuenta regresiva

`lib/useCountdown.ts` recalcula cada segundo a partir de la hora límite, no resta de un contador. Lo usan la tarjeta de `ReserveCountdown` y la línea de Mis servicios.

## D4 — `PaymentScreen`

- La ruta `Payment` recibe solo `serviceId`; el pago sale del detalle.
- Consulta el detalle cada 3 segundos con la pantalla a la vista y el servicio por confirmar. Las respuestas se numeran y una vieja no pisa una nueva.
- La pantalla guarda solo la acción en curso. Todo lo demás sale del servicio que respondió el backend.
- Con el pago confirmado reemplaza la ruta por el detalle.

## D5 — Detalle y lista

- `QuoteCard` recibe `reserve` y `direct` y muestra las dos filas.
- `OperatorOnTheWay` es la vista del servicio activo y pagado.
- Mis servicios usa el `Footer` común para "Nuevo servicio", como en C74.

## Pruebas

- Unitarias y de base: los tres campos nuevos y que el operador no los recibe.
- Pantalla con la red simulada (ADR-039): cotizaciones, confirmación, cuenta regresiva, cada salida, detalle pagado y lista.
