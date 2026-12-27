# Spec — 287: recogida y destino en un solo mapa

**Basado en:** `docs/proposals/287-mapa-unico/proposal.md`

## REQ-MU-001: la API exige el destino

`POST /services` exige `destLat` y `destLng` en los dos tipos de servicio, dentro de Colombia (ADR-010). Sin alguno: 400. La respuesta de lectura sigue admitiendo `null` para las solicitudes anteriores.

```gherkin
Escenario: varada sin destino
  Cuando un cliente envía un servicio BREAKDOWN sin destLat ni destLng
  Entonces la API responde 400 y no crea el servicio

Escenario: solicitud anterior sin destino
  Dado un servicio guardado sin destino
  Cuando el cliente lo consulta
  Entonces lo recibe con destLat y destLng en null
```

## REQ-MU-002: un solo mapa con dos puntos

La pantalla muestra un mapa, los botones «Recogida» y «Destino» y los pines A (recogida) y B (destino), con letra además del color.

- Tocar el mapa mueve el punto seleccionado. Los dos pines se arrastran.
- «Confirmar recogida» pasa el mapa a destino; «Confirmar destino» deja ver ambos pines. Tocar un botón permite corregir ese punto.
- Con los dos puestos, el botón del pie es «Solicitar» y envía recogida y destino.
- Un punto fuera de Colombia no se guarda y se avisa «Destrabe solo funciona en Colombia. Elija un punto dentro del país.».
- El botón de ubicación pone el punto seleccionado en el GPS.

```gherkin
Escenario: varada con GPS
  Dado un cliente con GPS
  Cuando abre Nuevo servicio en Varada
  Entonces la recogida (A) queda en su posición
  Y «Confirmar recogida» está habilitado

Escenario: recorrido completo
  Cuando confirma la recogida, toca el mapa y confirma el destino
  Entonces ve A y B y el botón «Solicitar» envía los dos puntos
```

## REQ-MU-003: GPS (ADR-037)

- Varada: la recogida empieza en el GPS. Traslado: no se marca sola.
- El GPS no pisa un punto ya elegido; sí lo hace «Usar mi ubicación».
- El destino no usa GPS salvo ese botón.
- Sin GPS, la app avisa y deja marcar a mano.

## REQ-MU-004: qué punto falta

Mientras falte un punto, el botón principal está deshabilitado y el texto dice «Falta la recogida: tóquela en el mapa.» o «Falta el destino: tóquelo en el mapa.».

## REQ-MU-005: lo que no cambia

`MapPicker` y la pantalla donde el operador marca su ubicación siguen igual.
