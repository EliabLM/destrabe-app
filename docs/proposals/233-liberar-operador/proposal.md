# Propuesta — 233: liberar al operador si la reserva no se paga en 10 minutos

**Issue:** #233 · **Spec padre:** #227 · **Rama:** `feature/233-liberar-operador`

## Por qué

Desde #231, aceptar una cotización deja el servicio por confirmar (`AWAITING_PAYMENT`) y el operador queda apartado hasta que el cliente pague la reserva. Hoy esa espera no termina nunca: si el cliente no paga, el operador sigue atado al servicio y la solicitud deja de recibir cotizaciones. El spec #227 le da al cliente 10 minutos y deja al operador retirarse antes del pago.

## Qué cambia

- Al aceptar se fija la hora límite del pago: 10 minutos. El detalle del servicio la entrega al cliente y al operador.
- Un barrido periódico, como el de las solicitudes (ADR-024), libera los servicios por confirmar cuya hora límite pasó.
- El operador asignado puede retirarse sin costo antes del pago, con el mismo resultado.
- Liberar quita al operador y su cotización, renueva el vencimiento de la solicitud y la deja `QUOTED` si quedan otras cotizaciones o `PENDING` si no. El operador puede volver a cotizar.
- Aceptar otra cotización reutiliza el pago del servicio con los importes nuevos.
- Ningún pago se confirma después de la hora límite, aunque el barrido no haya pasado.
- Migración aditiva: la columna de la hora límite y su valor para los servicios por confirmar que ya existen.

## Alternativas descartadas

- Cancelar el servicio al vencer el plazo: obliga al cliente a empezar de cero (historia 11 del spec).
- Guardar la hora límite en el servicio: el detalle del operador por confirmar (#232) solo deja pasar los campos de la vista previa y el pago; en el pago llega sin tocar esa lista.

## Fuera de alcance

Los intentos de pago y el pago tardío pendiente de devolución (#234), Wompi y su consulta antes de vencer el plazo (#236, #237), la cuenta regresiva en la app (#238, #239) y ocultar los datos del cliente (#232).

## Rollback

La imagen anterior sigue funcionando: ignora la columna nueva. Los servicios que acepte quedan con la hora límite vacía y, al volver a desplegar esta versión, el barrido los libera en su primera pasada. La columna se puede quitar después con un SQL revisado aparte (`ALTER TABLE "Payment" DROP COLUMN "dueAt"`).
