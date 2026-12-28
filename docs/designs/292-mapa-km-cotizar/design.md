# Design — 292: mapa y kilómetros antes de cotizar

**Spec:** `docs/specs/292-mapa-km-cotizar/spec.md`. Capturas O90 a O93 del Design de #284.

## D1 — Migración aditiva

Tipo `DistanceKind` (`ROAD`, `STRAIGHT_LINE`) y columnas `Service.distanceMeters Int?` y `Service.distanceKind DistanceKind?`. Las filas anteriores quedan en `NULL`.

## D2 — `backend/src/services/routeDistance.ts`

`measureRoute(origin, dest)` recibe los puntos ya redondeados y devuelve `{ meters, kind }`. Nunca lanza:

- Sin `env.MAPBOX_ACCESS_TOKEN`: línea recta.
- `fetch` a `https://api.mapbox.com/directions/v5/mapbox/driving/{lng},{lat};{lng},{lat}` con `overview=false` y `AbortSignal.timeout(2500)`.
- Respuesta 200 con `routes[0].distance` finito: `ROAD`, redondeado a metros.
- Cualquier otra cosa (estado no 2xx, sin ruta, error de red, tiempo agotado): aviso en el log con `reason` y, si hay, `status`, y línea recta (haversine).

## D3 — Ruta `POST /services`

Redondea los dos puntos con `roundCoord`, llama a `measureRoute` y después abre la transacción de siempre, que guarda `distanceMeters` y `distanceKind`.

## D4 — Vista previa

`ServicePreviewSource` y `toOperatorPreview` suman los dos campos. La consulta de `GET /services/nearby` los selecciona. `GET /api/operator/services` no cambia.

## D5 — Env

`MAPBOX_ACCESS_TOKEN`: `blankAsAbsent` y `/^(pk|sk)\.\S+$/`. Marcador en `backend/.env.example`.

## D6 — App

- `ServiceItem` suma `distanceMeters` y `distanceKind`. `formatKm` y `routeDistanceLabel` en `lib/format.ts`.
- `ApproxRouteMap`: `MapView` sin gestos, cámara ajustada a los dos puntos, `ShapeSource` con un polígono de 110 m por punto (`FillLayer` y `LineLayer` punteada) y la línea A–B, y `PointAnnotation` con `PointBadge`. Sin token, el aviso de siempre.
- `ServicePreview`: la pantalla de la spec. Vive dentro de `NearbyServicesScreen`: mientras está abierta reemplaza la lista, el encabezado dice «Solicitud» con flecha de volver y el botón atrás de Android la cierra. Así la hoja de cotizar, el aviso de enviado y la consulta periódica siguen en la misma pantalla y no cambia la navegación de las pestañas.
- Tarjeta de Cercanos y `QuoteSheet` agregan los kilómetros.

## Pruebas

- Unitarias de `measureRoute` y del env (sin base): Mapbox simulado con `fetch`.
- API con base real (`db/services.routeDistance.test.ts`): ruta, fallas, sin token, sin transacción abierta mientras se consulta Mapbox, misma vista previa y distancia para dos ubicaciones que se redondean igual, solicitud anterior sin destino.
- Pantalla con la red simulada (ADR-039): vista previa por carretera, en línea recta y sin destino, y paso a la hoja.
