# ADR-021: el operador ve datos aproximados hasta que se paga la reserva

**Fecha:** 16 de noviembre de 2026 (#9; #16, #17, #232, #233, #247, #250, #261 y #291 la amplían)
**Estado:** Aceptado. [ADR-063](./ADR-063-fotos-antes-de-cotizar.md) cambia lo que dice de la foto al implementar #284
**Aplica a:** `backend/src/services/serviceAccess.ts`, `backend/src/services/nearbyFilter.ts`, `GET /services/nearby`, `GET /services/:id` y `GET /api/operator/services`

## Contexto

Cualquier operador podía leer la ubicación exacta, la foto y los datos de un cliente que no iba a atender.

## Decisión

- **Operador no asignado:** solo ve servicios abiertos a cotización y en vista previa. Las coordenadas van con 3 decimales, unos 110 metros, suficientes para cotizar. No ve foto, direcciones, pago ni datos del cliente.
- **Filtro por distancia de `GET /services/nearby`:** una solicitud entra si su origen redondeado a 3 decimales, el mismo que se muestra, está dentro del radio. El operador elige el centro y el radio. Si el filtro usara la ubicación exacta, podría calcularla con búsquedas repetidas.
- **Operador asignado, con la reserva pagada** (pago `CONFIRMED`) y el servicio activo o completado: ve el detalle y el pago, y es el único operador que puede cambiar el estado. En su lista recibe además el nombre y el teléfono del cliente, sin ids ni otros datos.
- **Operador asignado, sin la reserva pagada** (servicio por confirmar): ve lo mismo que un operador no asignado, más el pago con sus importes y la hora límite (`dueAt`, ADR-050). No recibe nombre, teléfono, direcciones, foto ni coordenadas exactas, en el detalle ni en la lista. El criterio es el estado del pago, no el del servicio.
- **Operador asignado, con el servicio cancelado** (#250): lo mismo que sin la reserva pagada, con el pago `CONFIRMED` o `REFUNDED` (ADR-060). Ya no tiene que llegar a ningún lado ni llamar al cliente. El detalle agrega `cancelledAt`, `cancelledBy` y `noShowReport`, para que sepa qué pasó. La respuesta de `POST /services/:id/cancel` sigue la misma regla.
- **Cliente (y admin):** el detalle trae `operator` y, desde #249, `refundCases` (ADR-061), que el operador no recibe. Antes del pago, solo el tipo de grúa; con el pago confirmado, también nombre, teléfono y placa. El nombre espera porque Better Auth guarda el teléfono como `name` cuando la cuenta se crea por OTP y ninguna ruta del backend lo cambia: antes del pago, `name` sería el teléfono.

## Consecuencias

- `toOperatorPreview` es una lista de campos permitidos. Un campo nuevo del servicio queda oculto hasta que alguien lo agregue ahí.
- `shownOriginWithin` repite en SQL el redondeo de `roundCoord`. Si cambia uno, hay que cambiar el otro. `db/services.nearbyPrivacy.test.ts` mueve el centro y el radio, y falla si dos solicitudes que se muestran iguales se separan.
- La consulta filtra primero por la ubicación exacta con 100 metros de más, para usar el índice (ADR-025). Ese paso no cambia el resultado mientras el margen supere lo que mueve el redondeo, unos 79 metros como máximo. Con menos decimales hay que ampliar `ROUNDING_MARGIN_METERS`.
- Cerca del borde del radio, una solicitud puede entrar o quedar por fuera con una diferencia de hasta unos 79 metros frente a la distancia real.
- El radio mínimo sigue en 1 km. Uno menor no daría más precisión que las coordenadas que ya se muestran.
- `GET /services/nearby` ordena por fecha de creación. Ordenar por la distancia exacta abriría la misma fuga.
- `GET /api/operator/services` también elige sus campos uno por uno.
- La app valida la respuesta de esa lista con un esquema estricto (`listOperatorServicesResponseSchema`). Un campo nuevo haría fallar las versiones ya instaladas. Por eso la pestaña Activo toma la comisión, el neto y la hora límite de `GET /services/:id`.
- En la lista del operador los datos ocultos viajan en `null` (`client.name`, `client.phoneNumber`, `originAddress`, `destAddress`) y las coordenadas se redondean. La forma no cambia, así que el esquema estricto sigue valiendo.
- La lista de cotizaciones del cliente (`GET /services/:id/quotes`) trae `truckType` y `rating` de cada operador que cotizó, sin la placa. La placa llega solo en el `operator` del detalle, con el pago confirmado. Por eso la app no la muestra al elegir cotización, aunque el Design de #238 la dibuja.
- El tipo de vehículo y la marca y línea (#288, ADR-063) están en la lista blanca de `toOperatorPreview`: se ven antes del pago, igual que la descripción. Las listas del cliente y del operador los traen en `null` en las solicitudes anteriores, y sus esquemas estrictos los exigen: una app instalada antes de #288 deja de validar esas listas.
- La lista de cotizaciones y el `operator` del detalle del cliente traen `hasPhoto` (y el detalle, el `id` del perfil) para la foto de la grúa (#296, ADR-064). La foto no revela el nombre ni la placa; esos siguen esperando el pago.
- Si el `name` del operador trae 7 dígitos seguidos o más, la app lo toma por un teléfono y muestra "Operador de grúa" (#238).
- **Vehículos que carga** (#291): `GET /services/nearby`, la vista previa de `GET /services/:id` y las fotos de una solicitud abierta solo llegan al operador no asignado si el tipo de vehículo está en su lista, si la solicitud no tiene tipo o si ya la cotizó. Si no, el detalle y la foto responden 404 (ADR-022). El tipo no depende de la ubicación: el filtro por distancia no cambia. Un operador sin perfil no se filtra por tipo, como antes de #291: no puede cotizar sin perfil.
- Al liberarse un servicio por confirmar (ADR-050), el operador deja de estar asignado: si la solicitud sigue abierta, la ve en vista previa como cualquier otro operador, sin el pago.
