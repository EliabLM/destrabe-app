# Spec — 292: mapa y kilómetros antes de cotizar

**Basado en:** `docs/proposals/292-mapa-km-cotizar/proposal.md`

## REQ-KM-001: distancia por carretera al crear

`POST /services` calcula una vez la distancia entre la recogida y el destino redondeados a 3 decimales (ADR-063) con la API de direcciones de Mapbox (`driving`). Guarda `distanceMeters` (entero) y `distanceKind = ROAD`. No la vuelve a calcular.

```gherkin
Escenario: Mapbox responde
  Dado un token de Mapbox configurado
  Cuando un cliente crea una solicitud
  Entonces el backend consulta Mapbox con los puntos redondeados
  Y guarda la distancia de la ruta con distanceKind ROAD
```

## REQ-KM-002: línea recta si Mapbox no sirve

Si no hay token, si Mapbox responde con error o sin ruta, si la red falla o si tarda más de 2,5 segundos, la solicitud se crea igual con la distancia en línea recta entre los puntos redondeados y `distanceKind = STRAIGHT_LINE`. Se registra un aviso con el motivo, sin la URL ni el token.

```gherkin
Escenario: Mapbox falla
  Cuando Mapbox responde 500, tarda o no hay token
  Entonces la API responde 201
  Y la solicitud queda con la distancia en línea recta y distanceKind STRAIGHT_LINE
```

## REQ-KM-003: sin transacción abierta

La consulta a Mapbox termina antes de abrir la transacción que crea la solicitud.

## REQ-KM-004: token validado y fuera del log

`MAPBOX_ACCESS_TOKEN` es opcional. Vacío cuenta como ausente. Si viene, debe empezar por `pk.` o `sk.`; si no, el backend no arranca. El token no aparece en ningún log.

## REQ-KM-005: la vista previa trae la distancia

`toOperatorPreview` agrega `distanceMeters` y `distanceKind`. Dos ubicaciones exactas que se redondean al mismo punto dan la misma vista previa y la misma distancia. Una solicitud anterior, sin destino o sin distancia calculada, trae los dos en `null`. La lista del operador (`GET /api/operator/services`) no cambia (ADR-021).

## REQ-KM-006: vista previa en la app

«Cotizar» en una tarjeta de Cercanos abre la vista previa «Solicitud»:

- Tarjeta con el tipo, el estado y la descripción.
- Mapa con la etiqueta «Puntos aproximados», A (recogida) y B (destino), un círculo de unos 110 metros en cada uno y una línea punteada entre los dos.
- Con distancia por carretera: «4,2 km por carretera» y «De la recogida al destino, con los puntos aproximados.».
- En línea recta, con tono de aviso: «3,1 km en línea recta» y «Aproximada: no pudimos calcular la ruta. Por carretera suele ser más.».
- Filas «Recogida · A 1,8 km de usted» y «Destino · Punto aproximado». Sin destino: «Sin destino · Solicitud anterior al destino obligatorio», sin B en el mapa y sin kilómetros.
- «La ubicación exacta y los puntos de referencia aparecen cuando el cliente pague la reserva.»
- El botón «Cotizar» abre la hoja de cotizar; la flecha de volver regresa a la lista.

La tarjeta de Cercanos agrega «4,2 km de recogida a destino» (o «3,1 km en línea recta») y la hoja de cotizar, «· 4,2 km».

```gherkin
Escenario: vista previa por carretera
  Dado un servicio cercano con 4.200 metros por carretera
  Cuando el operador toca «Cotizar»
  Entonces ve el mapa con A y B, «Puntos aproximados» y «4,2 km por carretera»
  Y al tocar «Cotizar» se abre la hoja con «· 4,2 km»

Escenario: solicitud anterior sin destino
  Dado un servicio sin destino
  Cuando el operador abre su vista previa
  Entonces ve «Sin destino» y no ve kilómetros
```
