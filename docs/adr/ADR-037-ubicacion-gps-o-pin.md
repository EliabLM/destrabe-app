# ADR-037: el GPS propone el punto y la persona lo corrige

**Fecha:** 6 de diciembre de 2026 (#20; #131, #133 y #137 la amplían)
**Estado:** Aceptado
**Aplica a:** `app/src/components/MapPicker.tsx`, `app/src/lib/location.ts`, `app/src/lib/useDeviceLocation.ts` y `AvailableToggleScreen`

## Contexto

La ubicación puede faltar: la persona niega el permiso, no hay señal o el GPS no responde. Y cuando llega, puede no ser el lugar exacto.

## Decisión

- **El permiso es solo "mientras se usa la app"** y la posición se lee una vez. No hay seguimiento.
- **Primero se usa la última posición conocida.** Si no hay, se espera al GPS hasta 8 segundos, y si no responde el mapa abre en el centro por defecto.
- **El centro por defecto solo ubica el mapa.** Nunca se toma como el punto elegido: la persona debe marcarlo.
- **El GPS no pisa un punto ya elegido**, salvo que la persona toque "Usar mi ubicación".
- **El destino de un traslado no usa GPS**, porque no es donde está la persona.
- **En la pestaña Disponible, encender el interruptor exige un punto; apagarlo, no.** Sin GPS se apaga con el último punto que tiene el servidor. Si tampoco hay, la app no envía nada.
- **El pin está hecho con vistas, no con un icono.** `PointAnnotation` lo dibuja como imagen, y en Android un SVG puede salir en blanco.

## Consecuencias

- El perfil de operador se puede crear disponible y sin punto. Ese operador no puede apagarse si no marca un punto: la app muestra "No disponible", pero el servidor lo sigue teniendo disponible (#178).
- El efecto de `MapPicker` depende solo de `location`. Si también dependiera de `asked`, al tocar "Usar mi ubicación" tomaría la lectura anterior e ignoraría la nueva.
- El pin se ancla por la punta. Si cambia su forma, hay que revisar `PIN_TIP`.
