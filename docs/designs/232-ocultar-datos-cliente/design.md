# Design — 232: ocultar los datos del cliente al operador hasta que se pague la reserva

**Spec:** `docs/specs/232-ocultar-datos-cliente/spec.md`.

## D1 — Un solo criterio

`serviceAccess.ts` suma `isReservePaid(payment)`: `payment?.status === 'CONFIRMED'`. Es el criterio de las tres rutas. No mira el estado del servicio: un `ACTIVE` sin pago confirmado ya no existe tras la migración de #231, y un `CANCELLED` solo muestra datos si alguna vez se pagó.

## D2 — Detalle del operador asignado

Sin pago confirmado responde `{ ...toOperatorPreview(service), payment }`. Con pago confirmado, lo de hoy. `toOperatorPreview` sigue siendo la lista de campos permitidos (ADR-021).

## D3 — Lista del operador

La consulta trae `payment.status` y el mapeo oculta los campos con `maskUnpaidListItem`. La forma de `operatorServiceItemSchema` no cambia.

## D4 — Detalle del cliente

La consulta suma `assignedOperator` con `truckType`, `licensePlate` y `user.name`/`phoneNumber`. `toClientOperatorView` arma `operator` con la lista de campos de D1; `GET /services/:id/quotes` deja de pedir la placa y se quita `assignedOperator` del resultado.

## D5 — App

`ServiceItem` suma `operator?` opcional. `ActiveServiceScreen` ya omite las filas sin valor; una prueba de pantalla lo fija.

## Pruebas

Rutas con Prisma simulado (detalle y lista, campo por campo) y una prueba con base de datos del recorrido completo.
