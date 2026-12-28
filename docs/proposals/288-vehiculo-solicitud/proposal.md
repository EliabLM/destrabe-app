# Propuesta — 288: tipo de vehículo, marca y línea en la solicitud

**Issue:** #288 · **Spec padre:** #284 · **Rama:** `feature/288-vehiculo-solicitud`

## Por qué

El operador cotiza sin saber qué va a cargar. El spec #284 hace obligatorio el tipo de vehículo y un texto con la marca y la línea, y ordena mostrarlos al cliente y al operador.

## Qué cambia

- `POST /services` exige `vehicleType` (moto, automóvil, camioneta o SUV, van o microbús, camión o bus) y `vehicleDescription` (marca y línea, texto con recorte y límite). Sin ellos responde 400.
- El servicio guarda las dos columnas, nulas en las solicitudes anteriores.
- Las respuestas que ya traen el servicio los incluyen: lista y detalle del cliente, cercanos, vista previa y detalle del operador, y su lista de servicios.
- La app pide el tipo y el texto en «Nuevo servicio», dice qué falta, y los muestra en la lista, el detalle y los cercanos. Sin datos muestra «Vehículo sin especificar».
- Migración aditiva: un enum y dos columnas nulas.

## Alternativas descartadas

- Dos campos de texto, marca y línea: el spec los une en uno.
- Rellenar las solicitudes anteriores con un valor falso: la lista y el filtro de #291 distinguen «sin tipo».

## Fuera de alcance

Que el operador marque los vehículos que carga y el filtro de cercanos (#291), el mapa único (#287), los puntos de referencia (#289), las fotos y los kilómetros (#292, #293).

## Rollback

La imagen anterior ignora las columnas nuevas. Quitarlas es un SQL revisado aparte.
