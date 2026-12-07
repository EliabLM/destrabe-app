# Design — 58: mostrar el número de ofertas en los servicios cercanos

**Spec:** `docs/specs/58-ofertas-servicio-cercano/spec.md`. Sin migración ni cambios de backend.

## D1 — Helper puro `app/src/lib/quoteCount.ts`

`quoteCountLabel(count: unknown): string | null` aplica REQ-OF-001/002.

## D2 — Tipo

`ServiceItem.quoteCount?: number | null` en `app/src/stores/servicesStore.ts`; el tipo de `/nearby` ya es `ServiceItem[]`. `@destrabe/shared` no define esa respuesta, no cambia.

## D3 — Pantalla

`renderService` en `NearbyServicesScreen` muestra `quoteCountLabel(item.quoteCount)` solo si no es `null`.

## Pruebas

Vitest sin render, en `backend/__tests__/` como las demás pruebas de `app/src/lib` (no hay entorno de componentes en la app). El criterio "test de componente" del issue se cubre con el helper, que decide todo el texto.
