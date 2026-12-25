# Propuesta — 231: confirmar el servicio solo cuando se paga la reserva

**Issue:** #231 · **Spec padre:** #227 · **Rama:** `feature/231-confirmar-con-reserva`

## Por qué

Hoy aceptar una cotización pone el servicio en `ACTIVE` antes de cualquier pago (ADR-023). El spec #227 cambia el modelo: el cliente paga por la app solo la reserva, que es la comisión, y el servicio se confirma cuando esa reserva se paga (ADR-048). Esta es la primera rebanada y la base de #232, #233 y #241.

## Qué cambia

- Estado nuevo `AWAITING_PAYMENT` («servicio por confirmar», ver `GLOSSARY.md`) entre `QUOTED` y `ACTIVE`.
- Aceptar deja el servicio por confirmar. Solo un pago confirmado lo pasa a `ACTIVE`, con la misma función para el webhook y la simulación.
- Se cobra la comisión guardada al aceptar, no el precio completo.
- El cliente cancela sin costo antes de pagar y reintenta un pago rechazado, sin el flag `reintentoPago`.
- Un servicio por confirmar no se completa y bloquea eliminar la cuenta del cliente y del operador.
- Migración aditiva: el valor nuevo del enum y el paso de los `ACTIVE` sin pago confirmado a `AWAITING_PAYMENT`.
- La app muestra el estado nuevo con los componentes que ya tiene.

## Alternativas descartadas

- Cancelar en la migración los `ACTIVE` sin pago: deja sin salida a servicios que el cliente todavía puede pagar. Moverlos a por confirmar es exactamente lo que son.
- Reutilizar `ACTIVE` con el pago pendiente: es el modelo actual, que deja a la vista los datos del cliente antes del pago.

## Fuera de alcance

Ocultar los datos del cliente antes del pago (#232), la hora límite, el barrido y el retiro del operador (#233), los intentos de pago y los pagos tardíos (#234), Wompi (#236, #237), las pantallas definitivas (#238, #239) y los textos legales (#241).

## Rollback

Desplegar la imagen anterior no basta: no conoce `AWAITING_PAYMENT` y fallaría al leer esos servicios. Antes hay que devolverlos a `ACTIVE` con un SQL revisado aparte (`UPDATE "Service" SET status = 'ACTIVE' WHERE status = 'AWAITING_PAYMENT'`). El valor del enum se queda: no estorba.
