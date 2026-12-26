# Spec — 247: consultar y cerrar devoluciones como administrador

**Basado en:** `docs/proposals/247-admin-devoluciones/proposal.md` · **Capability:** `payments` (modificada)

## REQ-AD-001: quién

Las rutas de `/api/admin/refund-cases` responden solo a un administrador. Sin sesión, 401. Con otro rol, 404, sin validar antes la petición (ADR-022).

## REQ-AD-002: lista

`GET /api/admin/refund-cases?status=&limit=&cursor=` responde `{ items, nextCursor }`.

- `status` es `PENDING` (por defecto) o `DONE`. `limit` va de 1 a 100, por defecto 20.
- Las pendientes salen de la más antigua a la más nueva; las hechas, de la más nueva a la más antigua. La fecha es la de apertura del caso.
- Un parámetro o un cursor inválido responde 400.

## REQ-AD-003: datos de cada caso

- `id`, `serviceId`, `amount`, `currency`, `reason`, `status`, `createdAt` y `dueDate`.
- `clientPhone`: `null` si el cliente eliminó su cuenta.
- `reference` y `transactionId` del intento de pago: `null` si el pago es anterior a los intentos.
- `clientReports`: reportes de no llegada hechos por el cliente. `operatorReports`: reportes recibidos por el operador asignado al servicio, o `null` si no hay.
- `closedAt`, `closedBy` (`id` y `name`) y `note`: `null` mientras esté pendiente.

## REQ-AD-004: fecha máxima

`dueDate` es el tercer día hábil después de la fecha de apertura, en la hora de Colombia, como `AAAA-MM-DD`. El día de apertura no cuenta. No son hábiles los sábados, los domingos ni los festivos nacionales (Ley 51 de 1983 y Ley 2578 de 2026).

```gherkin
Escenario: Semana Santa
  Dado un caso abierto el martes 23 de marzo de 2027
  Cuando el administrador lo consulta
  Entonces la fecha máxima es el martes 30 de marzo de 2027
```

## REQ-AD-005: cerrar

`POST /api/admin/refund-cases/:id/close` con `{ note? }` (hasta 500 caracteres):

- Deja el caso `DONE` con el administrador, la hora y la nota, y responde el caso.
- El pago pasa a `REFUNDED` solo si el caso es del cobro que confirmó el servicio. Un cobro tardío, doble o por otro valor no cambia el pago.
- Repetirlo responde 200 con el caso como quedó la primera vez. Dos cierres a la vez dejan uno solo.
- Un caso que no existe responde 404. No hay forma de reabrirlo.

## REQ-AD-006: después de cerrar

- El cliente puede eliminar su cuenta si no tiene otra devolución pendiente.
- `refund` en `GET /services/:id` deja de contar los cobros con la devolución hecha.
- Con el pago `REFUNDED`, el operador asignado deja de recibir los datos del cliente, pero sigue viendo quién canceló y si lo reportaron.
