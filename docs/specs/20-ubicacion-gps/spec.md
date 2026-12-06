# 20 — Spec: ubicación con GPS y pin ajustable

## ADDED

- REQ-UB-001 — `DEFAULT_CENTER` es Cartagena (`latitude` 10.391, `longitude` -75.479).
- REQ-UB-002 — `parseDefaultCenter(raw)` lee `"lat,lng"` (valor de `EXPO_PUBLIC_DEFAULT_CENTER`); con un valor ausente, mal formado o fuera de rango devuelve `DEFAULT_CENTER`.
- REQ-UB-003 — `initialPickerCenter(gps, fallback)` devuelve la posición GPS si existe; si no, el centro por defecto. Nunca devuelve Santiago.
- REQ-UB-004 — `locationFromPermission(status, position)` devuelve `{ source: 'gps', ... }` solo con permiso concedido y posición; con permiso denegado, sin posición o error devuelve `{ source: 'default', ... }` con el centro por defecto.
- REQ-UB-005 — `app.json` declara el permiso de ubicación "mientras se usa" con texto en español (plugin `expo-location`).
- REQ-UB-006 — "Nuevo servicio" elige origen (y destino en TRANSFER) en el mapa con pin arrastrable; no hay campos de latitud/longitud.
- REQ-UB-007 — "Servicios cercanos" busca desde la ubicación del selector, no desde coordenadas fijas.
- REQ-UB-008 — "Disponibilidad" envía la ubicación elegida en el selector; el perfil del operador no pide latitud/longitud.

## Escenarios

1. Sin variable de entorno, el centro es 10.391, -75.479. `EXPO_PUBLIC_DEFAULT_CENTER="6.2442,-75.5812"` lo cambia; `"abc"` o `"200,0"` se ignoran.
2. Con permiso y posición, el selector abre en el GPS y el pin se puede mover.
3. Sin permiso o sin señal, el selector abre en Cartagena y se elige punto tocando o arrastrando el pin.
4. Un operador en Cartagena ve un servicio creado en Cartagena (prueba manual en el PR).
5. `grep -ri "santiago\|-33.44\|-70.66" app/ shared/` no devuelve nada.
