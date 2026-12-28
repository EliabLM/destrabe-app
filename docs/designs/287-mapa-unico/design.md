# Design — 287: recogida y destino en un solo mapa

**Spec:** `docs/specs/287-mapa-unico/spec.md`. Sin migración Prisma.

## D1 — Shared y backend

`createServiceSchema`: `destLat` y `destLng` pasan de opcionales a obligatorios. La ruta los escribe tal cual. Las pruebas de base que crean servicios por la API envían el destino.

## D2 — App: `RouteMapPicker`

Componente nuevo en `app/src/components/RouteMapPicker.tsx`, controlado por `NewServiceScreen`: recibe `origin`, `dest`, `selected`, qué puntos están confirmados y los callbacks. Un `MapView` con un `PointAnnotation` por punto (`draggable`, `onDragEnd`) y un pin con la letra. `MapPicker` queda intacto para el operador.

## D3 — App: pantalla

`NewServiceScreen` guarda `selected` (`origin` o `dest`) y `confirmed`. «Confirmar X» marca el punto y selecciona el otro si falta. Se mantienen el interruptor Varada/Traslado, la descripción y la foto por enlace (los quitan #289 y #290).

## D4 — GPS

`useDeviceLocation` se usa sin cambios. Un efecto marca la recogida con el GPS solo en una varada y si no hay punto; «Usar mi ubicación» marca el punto seleccionado.

## Pruebas

`shared` (esquema), API HTTP con base de datos real (400 sin destino, solicitud anterior sin destino) y pantalla con la red simulada (ADR-039).
