# Design — 289: punto de referencia

**Spec:** `docs/specs/289-punto-referencia/spec.md`.

## D1 — Datos

Migración aditiva: `Service.originReference TEXT NULL` y `Service.destReference TEXT NULL`.

## D2 — Shared

`SERVICE_REFERENCE_MAX_LENGTH = 80` en `inputBounds.schema.ts`. `createServiceSchema` agrega `originReference` y `destReference` con `trim()` y `max(80)`; vacío pasa a `undefined`. Los esquemas estrictos de las listas (`serviceListItemSchema`, `operatorServiceItemSchema`) no cambian, para no romper las versiones instaladas (ADR-021).

## D3 — Backend

- `POST /services` las escribe.
- `toOperatorPreview` es lista blanca: no las incluye, así que la vista previa, `GET /services/nearby`, el servicio por confirmar y el cancelado no las traen.
- Con la reserva pagada, `GET /services/:id` devuelve la fila completa al operador asignado y por eso las incluye.
- `GET /api/operator/services` no las trae: la pestaña Activo las toma de `GET /services/:id`.
- `accountDeletion` las pone en `null` junto con las direcciones.

## D4 — App

`NewServiceScreen` guarda una referencia por punto y muestra el `Input` bajo el punto seleccionado. `ActiveServiceScreen` (`Confirmed`) muestra la referencia bajo cada punto. Sin dependencias nuevas.

## Pruebas

API HTTP con base de datos real, una por estado del servicio; esquema; pantallas con la red simulada (ADR-039).
