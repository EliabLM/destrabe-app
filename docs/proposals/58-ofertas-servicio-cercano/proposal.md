# Propuesta — 58: mostrar el número de ofertas en los servicios cercanos

**Issue:** #58 (DCC-24) · **Rama:** `feature/58-ofertas-servicio-cercano` · **Depende de:** #36, #57

## Por qué

Desde #57, `GET /services/nearby` devuelve `quoteCount` (cotizaciones que ya tiene el servicio) e incluye servicios `QUOTED`. La app no lo usa: el operador no sabe si compite con otros.

## Qué cambia

- `ServiceItem` admite `quoteCount` opcional.
- Cada tarjeta de `NearbyServicesScreen` muestra "Sin ofertas", "1 oferta" o "N ofertas".
- Si la respuesta no trae `quoteCount` (backend anterior), no se muestra contador.

## Fuera de alcance

Backend, ver las ofertas de otros operadores o sus importes. Sin feature flag: el issue lo retiró (regla del 6-dic, #90).

## Rollback

Revertir el PR. Sin migración.
