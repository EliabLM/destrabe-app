# Propuesta — 287: recogida y destino en un solo mapa

**Issue:** #287 · **Rama:** `feature/287-mapa-unico` · **Padre:** #284 · **Decisiones:** ADR-010, ADR-037, ADR-021

## Por qué

En un traslado el cliente marca dos mapas separados y en una varada no se pide el destino. El operador no puede estimar la distancia sin él.

## Qué cambia

- `NewServiceScreen` usa un solo mapa con los botones «Recogida» y «Destino». Tocar el mapa mueve el punto seleccionado y los dos pines se arrastran. Al confirmar la recogida el mapa pasa a destino; con los dos puestos, muestra ambos. Los pines llevan A y B.
- El destino es obligatorio en varada y en traslado: la API responde 400 sin él.
- En una varada la recogida empieza en el GPS; en un traslado, no. El GPS no pisa un punto ya elegido.
- La app dice qué punto falta y avisa si el punto cae fuera de Colombia.
- `MapPicker` no cambia: lo sigue usando el operador para su ubicación.

## Fuera de alcance

Vehículo (#288), punto de referencia (#289), fotos, vista previa del operador y buscador. Sin migración: `destLat` y `destLng` ya admiten vacío, así que las solicitudes anteriores se siguen viendo.

## Rollback

Revertir el PR. Sin migración.
