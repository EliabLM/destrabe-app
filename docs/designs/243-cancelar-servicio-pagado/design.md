# Design — 243: cancelar un servicio pagado con las reglas de devolución

**Spec:** `docs/specs/243-cancelar-servicio-pagado/spec.md`.

## D1 — Esquema

- Tabla `RefundCase`: `paymentId` (`Restrict`), `attemptId?` `@unique` (`Restrict`), `amount`, `currency`, `reason`, `status`, `note?`, `closedAt?`, `closedByUserId?` (`Restrict` a `User`), `createdAt`, `updatedAt`. Índices por `paymentId` y por `(status, createdAt)` para la lista del administrador (#247).
- Enums `RefundCaseReason` (`OPERATOR_CANCELLED`, `CLIENT_CANCELLED`) y `RefundCaseStatus` (`PENDING`, `DONE`). #245 y #246 agregan sus motivos.
- `Payment.confirmedAt?`, que `applyNotice` fija con `new Date()` al confirmar (ADR-041: el reloj lo controla la prueba).
- `Service.cancelledAt?` y `Service.cancelledBy?` (`UserRole`).
- Migración `20261228120000_refund_case`, solo aditiva y sin copiar datos.

## D2 — Módulo `paidCancellation.ts`

- `refundDecision({ role, confirmedAt, now, amount })` devuelve `{ refund, refundAmount, refundableUntil }`. Pura.
- `previewCancellation(serviceId, user)` lee sin bloquear y responde la regla de ahora.
- `cancelPaidService(serviceId, user, expectedRefund)` hace todo en una transacción.
- `CLIENT_REFUND_WINDOW_MINUTES = 5` vive en `shared`, porque la app también lo muestra.

## D3 — Orden de bloqueos (ADR-023, ADR-026)

1. Fuera de la transacción: el servicio, el dueño y el operador asignado. Si quien pide no es ninguno de los dos, 404.
2. Cuentas del cliente y del operador (`FOR SHARE`, `lockQuoteAccounts`).
3. Pago (`FOR UPDATE`).
4. Con las filas bloqueadas se vuelve a leer el servicio. Si ya no está `ACTIVE`, 409.
5. Se calcula la regla con la hora actual. Si difiere de `expectedRefund`, 409 `REFUND_CHANGED`.
6. `moveService` `ACTIVE → CANCELLED` (actor `CLIENT` u `OPERATOR`) con `cancelledAt` y `cancelledBy`. Si no cambió la fila, 409.
7. Con devolución, el caso.

Completar no bloquea el pago, pero escribe con el estado de origen; la cancelación también. Solo una de las dos mueve la fila.

## D4 — Rutas

- `GET /services/:id/cancellation` y `POST /services/:id/cancel` en `services.routes.ts`, con `cancelServiceSchema` de `shared` (`expectedRefund`).
- `PATCH /services/:id/status` rechaza `ACTIVE → CANCELLED` con 409 `CANCEL_CONFIRMATION_REQUIRED` antes de mover nada. La tabla de `serviceMachine.ts` admite `ACTIVE → CANCELLED` para `CLIENT` y `OPERATOR`; el `PATCH` es el que lo corta.
- Después de guardar: `refund_case_opened` en el log (ids, valor y motivo) y `operator_cancelled` con `notifyClient` si canceló el operador.

## Pruebas

- Base de datos (`cancelarPagado.lifecycle.test.ts`): cada fila de la regla, el límite exacto de 5 minutos con `Date` simulado, la consulta previa, el 409 `REFUND_CHANGED` sin cambios, permisos (404 y 409), el `PATCH` rechazado, cotizar después de cancelar, dos cancelaciones simultáneas y cancelar contra completar (`ROUNDS` vueltas, ADR-041), `confirmedAt` fijado al confirmar y el caso sin datos personales.
- Unitarias: `refundDecision`, `cancelServiceSchema` y la tabla de transiciones.
