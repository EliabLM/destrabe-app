# Propuesta — 232: ocultar los datos del cliente al operador hasta que se pague la reserva

**Issue:** #232 · **Spec padre:** #227 · **Rama:** `feature/232-ocultar-datos-cliente`

## Por qué

Con el servicio por confirmar (#231), `GET /api/operator/services` sigue entregando al operador elegido el nombre y el teléfono del cliente, y `GET /services/:id` la ubicación exacta, las direcciones y la foto. Las dos personas pueden arreglar por fuera y saltarse la reserva. Además, el cliente no recibe del servicio los datos del operador que lo va a atender.

## Qué cambia

- Mientras el pago de la reserva no esté confirmado, el operador asignado ve en el detalle y en su lista la misma vista aproximada de antes de ser elegido, más los importes. Aplica al servicio por confirmar y a uno cancelado que nunca se pagó.
- Con el pago confirmado, el operador ve lo que veía al ser asignado.
- El detalle del cliente trae un bloque `operator`: antes del pago, solo el tipo de grúa; con el pago confirmado, también nombre, teléfono y placa. Las cotizaciones del cliente dejan de traer la placa.
- La app no falla cuando esos datos no vienen.
- Se corrige la frase del spec de #231 sobre el 409: el operador y el admin reciben 403.

## Alternativas descartadas

- Quitar de la lista los servicios por confirmar: la pestaña Activo de #239 necesita verlos para decir que el cliente todavía no paga.
- Cambiar `operatorServiceItemSchema` (ADR-021): las versiones instaladas lo validan en modo estricto. La forma se conserva y los datos ocultos viajan en `null`.

## Fuera de alcance

La hora límite (#233), las pantallas del cliente y del operador (#238, #239).
