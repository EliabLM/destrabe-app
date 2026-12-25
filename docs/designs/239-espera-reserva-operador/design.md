# Design — 239: pantallas del operador mientras espera la reserva

**Spec:** `docs/specs/239-espera-reserva-operador/spec.md`. Solo cambia la app.

## D1 — Qué se consulta

- **Al abrir la pestaña:** `GET /api/operator/services` sin filtro, con `limit=100`, y se toma el primer `ACTIVE` o, si no hay, el primer `AWAITING_PAYMENT`. Es una sola consulta: con una por estado, un servicio que se confirma entre las dos no saldría en ninguna. Después, `GET /services/:id` para los importes y la hora límite (ADR-021).
- **Mientras espera:** solo `GET /services/:id`, con `usePolling`. Su estado dice el desenlace. Un operador liberado recibe la vista previa (`PENDING` o `QUOTED`) o 404, y uno cancelado sigue asignado y recibe `CANCELLED`.
- **Al confirmarse:** se carga otra vez como al abrir, porque el nombre y el teléfono solo vienen en la lista.

## D2 — Respuestas viejas

Cada carga, consulta o retiro toma un turno. Una respuesta de un turno anterior se descarta. Durante el retiro no se consulta.

## D3 — Módulos

- `lib/activeService.ts`: `loadActive` y `checkWaiting`.
- `components/ReserveCountdown.tsx` y `lib/useCountdown.ts`: los de #238, con la hora del servidor. La tarjeta recibe el título y las notas del operador. `useCountdown` se llama en un componente aparte, para no dibujar toda la pantalla cada segundo.
- `components/OperatorAmounts.tsx`: "Recibe del cliente", "Precio" y "Comisión", con las filas `AmountRow` de #238.
- `ActiveServiceScreen`: estados y acciones. `StatusBadge` recibe un texto.

## D4 — Retiro

`withdrawFromService` en `apiOperatorServices.ts`. Al terminar, `navigate('Cercanos', { withdrawn: true })`. Cercanos muestra el aviso y borra el parámetro. Un `ref` corta el segundo toque (ADR-033).

## D5 — La tasa

La hoja muestra el porcentaje de la comisión a partir del estimado del servidor (`commission / amount`). No calcula ningún importe (ADR-012).

## Diferencias con el Design

- Con el pago confirmado se muestra también "Destino", que el Design no dibuja: un traslado no se puede atender sin él. La descripción lleva como título el tipo de servicio, igual que por confirmar, para que "Llamar" y "Cómo llegar" queden a la vista.
- La ubicación aproximada va con 3 decimales, los que entrega el servidor.
- Los colores de la cuenta con poco tiempo son los de #238.
