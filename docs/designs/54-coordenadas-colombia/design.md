# Design — 54: aceptar solo coordenadas dentro de Colombia

**Spec:** `docs/specs/54-coordenadas-colombia/spec.md`. Sin migración ni cambios en la app.

## D1 — Constantes y mensaje

En `inputBounds.schema.ts`: `COLOMBIA_LATITUDE_MIN/MAX`, `COLOMBIA_LONGITUDE_MIN/MAX` y `COLOMBIA_ONLY_MESSAGE`. Las constantes mundiales `LATITUDE_*`/`LONGITUDE_*` se conservan: `parseDefaultCenter` (app) las usa y no cambia.

## D2 — Esquemas

`latitudeSchema`, `longitudeSchema`, `latitudeQuerySchema` y `longitudeQuerySchema` pasan a usar los límites de Colombia con el mensaje en `.min()`/`.max()`. Como todos los esquemas ya los comparten, no hay que tocar `service.schema.ts` ni `operator.schema.ts`.

## Pruebas

Vitest en `shared/__tests__/inputBounds.schema.test.ts` (esquemas) y una prueba de ruta en `backend/__tests__/` que verifica el 400 con el mensaje en `POST /services`. Las pruebas existentes con puntos fuera de Colombia (0,0 y extremos del mundo) pasan a Bogotá y a los bordes del rectángulo. El seed no usa coordenadas.
