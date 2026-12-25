# Design — 240: cotización mínima de $50.000

**Spec:** `docs/specs/240-cotizacion-minima/spec.md`. Sin migración.

## D1 — Constante y dos esquemas

`QUOTE_AMOUNT_MIN_COP = 50_000`. `copAmountSchema` (crear y estimar) usa el mínimo. Un esquema nuevo, `acceptedAmountSchema`, solo exige entero positivo hasta el máximo y lo usa `acceptQuoteSchema`.

## D2 — App

`amountRangeMessage` y la ayuda de `QuoteSheet` leen la constante; la ayuda deja de llevar el texto fijo.

## D3 — Datos

Las pruebas de API que cotizan por debajo del mínimo suben a 50.000 o más. Las que insertan la cotización directo en la base conservan el importe bajo: son las cotizaciones viejas de REQ-CM-003.

## Pruebas

Vitest en `shared` y `backend`, Jest en `app`.
