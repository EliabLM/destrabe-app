# Propuesta — 234: guardar cada intento de pago y marcar los pagos tardíos o dobles

**Issue:** #234 · **Spec padre:** #227 · **Rama:** `feature/234-intentos-de-pago`

## Por qué

Hoy el aviso de la pasarela nombra el pago del servicio, no el cobro que se hizo. Ese pago conserva su `id` cuando se rechaza y se reintenta, o cuando se acepta otra cotización (ADR-050). Un aviso tardío de un cobro anterior puede confirmar el servicio con otro importe. Y un cobro aprobado después de cancelar o de vencer el plazo no deja rastro: el webhook responde el estado guardado y se olvida.

## Qué cambia

- Una tabla nueva guarda cada intento de pago: referencia única, valor, moneda, estado, transacción y fechas.
- Pedir pagar otra vez reutiliza el intento abierto. Solo se crea otro si el anterior terminó sin aprobarse.
- El aviso nombra el intento por su referencia y trae valor, moneda y transacción. Solo confirma si todo coincide.
- Un cobro aprobado que no puede confirmar el servicio queda en la tabla como pendiente de devolución, con el motivo, y sale en el log sin datos personales.
- El pago simulado pasa por los mismos intentos.
- Migración aditiva: la tabla y sus dos enums.

## Alternativas descartadas

- Guardar la referencia en `Payment`: el intento anterior se pierde al crear el siguiente.
- Solo registrar en el log los cobros que no confirman: el log se borra y no sirve para gestionar la devolución (#228).

## Fuera de alcance

Gestionar la devolución y mostrarla en la app (#228), Wompi, su firma y su consulta (#236, #237), y las pantallas de pago (#238, #239).

## Rollback

La imagen anterior ignora la tabla. Mientras corra, liberar o cancelar no cierra los intentos abiertos; al volver a esta versión, un intento cuyo valor ya no es el de la reserva no se reutiliza ni confirma. La tabla se puede quitar después con un SQL revisado aparte.
