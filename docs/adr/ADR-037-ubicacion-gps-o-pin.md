# ADR-037: el GPS propone el punto y la persona lo corrige

**Fecha:** 6 de diciembre de 2026 (#20; #131, #133, #137, #178, #186 y #287 la amplían)
**Estado:** Aceptado
**Aplica a:** `app/src/components/MapPicker.tsx`, `app/src/components/RouteMapPicker.tsx`, `app/src/lib/location.ts`, `app/src/lib/useDeviceLocation.ts`, `AvailableToggleScreen` y `PATCH /api/operator/location`

## Contexto

La ubicación puede faltar: la persona niega el permiso, no hay señal o el GPS no responde. Y cuando llega, puede no ser el lugar exacto.

## Decisión

- **El permiso es solo "mientras se usa la app"** y la posición se lee una vez. No hay seguimiento.
- **Primero se usa la última posición conocida.** Si no hay, se espera al GPS hasta 8 segundos, y si no responde el mapa abre en el centro por defecto.
- **El centro por defecto solo ubica el mapa.** Nunca se toma como el punto elegido: la persona debe marcarlo.
- **El GPS no pisa un punto ya elegido**, salvo que la persona toque "Usar mi ubicación".
- **El destino no usa GPS** (#287), porque no es donde está la persona; solo el botón «Usar mi ubicación» lo pone ahí. La recogida de una varada empieza en el GPS; la de un traslado, no. Al pasar de varada a traslado se quita una recogida que vino del GPS y la persona no tocó. `MapPicker` sigue siendo el mapa del operador.
- **En la pestaña Disponible, encender el interruptor exige un punto; apagarlo, no.** Sin GPS se apaga con el último punto que tiene el servidor. Si tampoco hay, la app envía solo `available: false`; la ruta lo acepta sin coordenadas y conserva el punto que tenga. Cualquier otro cuerpo sin las dos coordenadas responde 400. Al apagar, la pantalla cambia a "No disponible" solo cuando el servidor lo confirma. Mientras el servidor no ha respondido el estado, o si la consulta falla, la tarjeta no dice si está disponible y no muestra el interruptor, porque apagado o encendido también lo afirmaría.
- **El pin está hecho con vistas, no con un icono.** `PointAnnotation` lo dibuja como imagen, y en Android un SVG puede salir en blanco.

## Consecuencias

- El perfil de operador se puede crear disponible y sin punto. Ese operador puede apagarse sin marcar uno, y para volver a encenderse sí debe marcarlo.
- Si la consulta del estado falla, el operador tampoco puede apagarse desde la app hasta que una consulta responda, con "Reintentar" o al abrir de nuevo la app.
- El efecto de `MapPicker` depende solo de `location`. Si también dependiera de `asked`, al tocar "Usar mi ubicación" tomaría la lectura anterior e ignoraría la nueva.
- El pin se ancla por la punta. Si cambia su forma, hay que revisar `PIN_TIP`.
