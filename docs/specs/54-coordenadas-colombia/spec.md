# Spec — 54: aceptar solo coordenadas dentro de Colombia

**Basado en:** `docs/proposals/54-coordenadas-colombia/proposal.md` · **Capability:** `input-bounds`

## REQ-CO-001: rectángulo de Colombia

- Latitud entre -4,3 y 13,6 y longitud entre -82,0 y -66,8, ambos extremos incluidos.
- Se aplica a `originLat/originLng` y `destLat/destLng` (`POST /services`), `lat/lng` (`GET /services/nearby`) y `lastLatitude/lastLongitude` (`updateLocationSchema` y `createOperatorProfileSchema`).

## REQ-CO-002: mensaje de rechazo

- Un punto fuera del rectángulo responde 400 `VALIDATION_ERROR` con el mensaje "Por ahora Destrabe solo funciona en Colombia" en el `issue` de ese campo.
- Valores no finitos (NaN, Infinity) siguen rechazados.

```gherkin
Escenario: Cartagena
  Cuando se crea un servicio con origen (10,391, -75,479)
  Entonces se acepta

Escenario: borde San Andrés
  Cuando el origen es (12,58, -81,70)
  Entonces se acepta

Escenario: Santiago de Chile
  Cuando el origen es (-33,44, -70,66)
  Entonces responde 400 con "Por ahora Destrabe solo funciona en Colombia"

Escenario: nearby y ubicación del operador
  Cuando lat/lng o lastLatitude/lastLongitude están fuera del rectángulo
  Entonces responde 400
```
