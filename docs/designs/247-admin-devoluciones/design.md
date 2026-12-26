# Design — 247: consultar y cerrar devoluciones como administrador

**Spec:** `docs/specs/247-admin-devoluciones/spec.md`.

## D1 — Fecha máxima

`shared/src/businessDays.ts`: `refundDueDate(openedAt)`. Está en `shared` para que la app del cliente (#249) use la misma regla. Colombia no cambia de hora, así que basta restar 5 horas; no usa `Intl` (ADR-038). Los festivos se calculan por año: seis fijos, ocho que pasan al lunes y cinco que dependen de la Pascua.

## D2 — Módulo `adminRefundCases.ts`

- `listAdminRefundCases(status, page)`: usa el índice `[status, createdAt]` y el cursor de `listCursor.ts`, que gana el sentido ascendente.
- `closeRefundCase(id, adminId, note)`: en una transacción relee el rol del administrador (`FOR SHARE`), bloquea el pago (`FOR UPDATE`), escribe el caso solo si sigue `PENDING` y, si le corresponde, el pago.
- El caso es del cobro que confirmó si su intento está `APPROVED` o si no tiene intento (pagos anteriores a #234).

## D3 — Rutas

`admin.routes.ts`, montado en `/api/admin/refund-cases`: `requireAuth`, luego el rol (404) y luego la validación. No toca `/api/admin/operator-invitations`.

## D4 — Detalle del servicio

`GET /services/:id` excluye de `refund` los intentos con el caso `DONE`. La vista del operador sin reserva pagada suma `cancelledAt`, `cancelledBy` y `noShowReport`.

## Pruebas

- Unitarias: `refundDueDate` y los esquemas.
- Base de datos (`adminDevoluciones.lifecycle.test.ts`): permisos, orden, páginas, datos, conteos, cierre, repetición, cierres simultáneos, cada tipo de cobro y lo que cambia después.
