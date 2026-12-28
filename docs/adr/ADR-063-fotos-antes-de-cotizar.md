# ADR-063: el operador ve las fotos y la distancia antes de cotizar

**Fecha:** 27 de diciembre de 2026 (#284)
**Estado:** Aceptado. Las fotos, en la API desde #293 y en la app desde #295; el vehículo, desde #288; los kilómetros, desde #292
**Aplica a:** la vista previa del operador (`toOperatorPreview`), `GET /services/nearby`, `GET /services/:id` y `backend/src/services/routeDistance.ts`

## Contexto

El ADR-021 oculta la foto hasta que se paga la reserva. Así el operador cotiza sin saber si el vehículo está chocado o en un sótano, y la foto no le sirve a nadie.

## Decisión

- **La vista previa incluye las fotos de la solicitud**, además del tipo de vehículo, la marca y la línea, y los kilómetros. Un servicio cancelado deja de mostrar las fotos al operador.
- **La app avisa al cliente antes de agregar una foto** que la verán los operadores cercanos, y le pide evitar personas y placas.
- **Los kilómetros se calculan con los puntos redondeados a 3 decimales**, los mismos que ve el operador. Con los exactos, la distancia permitiría acercarse a la ubicación real.
- Lo demás del ADR-021 sigue igual: nombre, teléfono, direcciones y ubicación exacta esperan el pago. Los puntos de referencia, también.

## Consecuencias

- Una foto puede mostrar una placa o una fachada aunque la app advierta. Se acepta ese riesgo a cambio de cotizaciones con mejor información.
- Los kilómetros tienen el margen del redondeo, unos 110 metros por punto.
- `toOperatorPreview` recibe la lista de fotos aparte, `[{ id }]`. La vista del operador asignado con el servicio cancelado la manda vacía.
- La app muestra las miniaturas en la tarjeta de cercanos y las abre a pantalla completa (#295). Las pide a la API con la sesión del operador.
- Un operador puede pedir una foto mientras la solicitud recibe cotizaciones si la ve en la vista previa de `GET /services/:id`: desde #291, el tipo de vehículo está en su lista, la solicitud no tiene tipo o ya la cotizó. `canSeePhotos` recibe esa respuesta en `PhotoViewer.receives`.
- Los kilómetros se calculan una sola vez, al crear la solicitud y fuera de la transacción. Si Mapbox falla, tarda más de 2,5 segundos o no hay token, se guarda la línea recta con `distanceKind = STRAIGHT_LINE` y la app la marca como aproximada. Las solicitudes anteriores quedan sin distancia.

- La foto de la grúa (#296) no es de la vista previa: la ven su operador, el administrador y los clientes con una cotización o un servicio de ese operador (ADR-064).

## Alternativas descartadas

- Mostrar la foto solo después del pago: llega tarde para cotizar.
- Revisar o difuminar las fotos en el backend: agrega un proceso pesado y puede fallar.
