# Design — 245: reportar que el operador no llegó

**Spec:** `docs/specs/245-reporte-operador-no-llego/spec.md`.

## D1 — Esquema

- Tabla `NoShowReport`: `serviceId` `@unique`, `clientProfileId`, `operatorProfileId` (las tres `Restrict`) y `createdAt`. Índices por cliente y por operador, para los conteos de #247.
- `RefundCaseReason` suma `OPERATOR_NO_SHOW`.
- Migración `20261229180000_no_show_report`, solo aditiva. No usa el valor nuevo: Postgres no lo permite en la transacción que lo crea.

## D2 — Módulos

- `paidCancellation.ts` separa `closePaidService(tx, …)`: mueve `ACTIVE → CANCELLED` con el operador leído en la condición y abre el caso si hay motivo. La usan cancelar y reportar.
- `noShowReport.ts`: `noShowReportableFrom` (pura), `previewNoShow` y `reportNoShow`.
- `NO_SHOW_MARGIN_MINUTES` (15) y `NO_SHOW_DEFAULT_ARRIVAL_MINUTES` (30) en `shared`. La ayuda de la hoja de cotizar usa la primera (ADR-054).

## D3 — Orden de bloqueos

El de ADR-055: cuentas (`FOR SHARE`), pago (`FOR UPDATE`) y servicio. Con las filas tomadas se vuelve a leer el estado y los minutos de la cotización aceptada, se compara la hora y se escribe.

## D4 — Rutas

`GET` y `POST /services/:id/no-show` en `services.routes.ts`. `GET /services/:id` incluye `noShowReport`.

## Pruebas

- Base de datos (`reporteNoLlego.lifecycle.test.ts`): límite exacto con `Date` simulado, minutos nulos y fuera de rango, reporte y caso guardados, permisos, estados, detalle y carreras. `cancelarPagado.lifecycle.test.ts` suma el cambio de operador durante la espera.
- Unitarias: `noShowReportableFrom`.
