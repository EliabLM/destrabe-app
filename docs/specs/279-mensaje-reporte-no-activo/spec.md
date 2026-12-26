# Spec — 279: mensaje propio al reportar un servicio que no está activo

**Issue:** #279 · **ADR:** 042, 055 y 058

## Qué falla

`GET` y `POST /services/:id/no-show` sobre un servicio que no está activo responden 409 `INVALID_TRANSITION` con «Only an active service can be cancelled this way». El texto habla de cancelar, no de reportar.

## REQ-NR-001: el reporte tiene su propio código

Si el servicio no está `ACTIVE` con el pago `CONFIRMED`, las dos rutas responden 409 `NOT_REPORTABLE` con «Only an active service can be reported» y no cambian nada.

```gherkin
Escenario: servicio por confirmar, completado o cancelado
  Dado un servicio del cliente que no está activo
  Cuando el cliente consulta desde cuándo puede reportar, o reporta
  Entonces recibe 409 NOT_REPORTABLE con el texto del reporte
```

## REQ-NR-002: la cancelación no cambia

`GET /services/:id/cancellation` y `POST /services/:id/cancel` siguen respondiendo 409 `INVALID_TRANSITION` con «Only an active service can be cancelled this way».

## REQ-NR-003: la app lo explica

La app muestra «Ya no puede reportar al operador: el servicio no está activo.» cuando el reporte falla con `NOT_REPORTABLE`.

## Fuera de alcance

Los demás 409 del reporte (sin operador asignado, cuenta eliminada o un cambio simultáneo) conservan su código.
