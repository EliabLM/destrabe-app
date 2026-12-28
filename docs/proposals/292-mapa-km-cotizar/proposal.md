# Propuesta — 292: mapa y kilómetros antes de cotizar

**Issue:** #292 · **Rama:** `feature/292-mapa-km-cotizar` · **Padre:** #284 · **Decisiones:** ADR-021, ADR-022, ADR-063, ADR-018

## Por qué

El operador ve la recogida y el destino como coordenadas en texto. Para cotizar necesita verlos en un mapa y saber cuántos kilómetros hay entre ellos.

## Qué cambia

- Al crear la solicitud, el backend pide a Mapbox la distancia por carretera entre los puntos redondeados a 3 decimales, los mismos que ve el operador (ADR-063). La guarda con su tipo: por carretera o en línea recta.
- Si Mapbox falla, tarda más de 2,5 segundos o no hay token, guarda la distancia en línea recta entre esos mismos puntos. La solicitud se crea igual.
- La llamada ocurre antes de abrir la transacción.
- Variable nueva `MAPBOX_ACCESS_TOKEN`, opcional y validada. No sale en el log.
- La vista previa del operador (`GET /services/nearby` y `GET /services/:id`) trae `distanceMeters` y `distanceKind`.
- En la app, «Cotizar» en Cercanos abre la vista previa: mapa con A y B aproximados, los kilómetros y el botón «Cotizar», que abre la hoja de siempre. La tarjeta y la hoja muestran los kilómetros.

## Fuera de alcance

Vehículo (#288), fotos (#295), puntos de referencia (#289) y nombres de barrio. Las solicitudes anteriores no se recalculan.

## Rollback

Desplegar la imagen anterior: la migración solo agrega dos columnas que admiten vacío y un tipo enumerado. Para deshacer el esquema, un SQL aparte que borre las columnas y el tipo.
