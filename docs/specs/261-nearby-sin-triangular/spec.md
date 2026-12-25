# Spec — 261: la búsqueda de cercanos no revela la ubicación exacta

**Issue:** #261 · **Capability:** `nearby-services` (modificada) · **ADR:** 021, 025 y 048

## Qué falla

`GET /services/nearby` responde coordenadas con 3 decimales, pero filtra con la distancia a la ubicación exacta. El operador elige el centro y el radio. Si repite la búsqueda moviendo cualquiera de los dos y anota cuándo aparece y desaparece una solicitud, calcula la ubicación exacta del cliente antes de que se pague la reserva.

## REQ-NT-001: el filtro usa la ubicación que se muestra

Una solicitud entra en el resultado si la distancia entre el centro y su origen **redondeado a 3 decimales** es menor o igual al radio. El redondeo es el mismo de la respuesta (`roundCoord`).

```gherkin
Escenario: mover el centro o el radio
  Dado cuatro solicitudes en puntos distintos que se muestran con las mismas coordenadas
  Cuando un operador repite la búsqueda moviendo el centro o cambiando el radio en pasos de unos metros
  Entonces cada búsqueda trae las cuatro o ninguna

Escenario: puntos en el límite del redondeo
  Dado una solicitud cuyas coordenadas terminan en medio milésimo
  Y otra ubicada en las coordenadas que se muestran de la primera
  Cuando un operador repite la búsqueda alrededor del radio
  Entonces cada búsqueda trae las dos o ninguna
```

## REQ-NT-002: radio

El radio sigue entre 1 y 25 km. Un radio más fino no revela más, porque el filtro no depende de la ubicación exacta (REQ-NT-001).

## REQ-NT-003: el índice

La consulta sigue usando `Service_open_origin_geog_idx`, sin migración.

## Fuera de alcance

La forma de la respuesta, el orden (fecha de creación), el límite de 50 y la app no cambian.
