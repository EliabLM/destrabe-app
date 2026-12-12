# Spec — 178: apagar la disponibilidad sin ubicación guardada

**Issue:** #178 · **Tipo:** fix

## Qué falla

El perfil de operador se puede crear disponible y sin punto. Ese operador apaga el interruptor, la app muestra "No disponible" y no envía nada: `PATCH /api/operator/location` exige coordenadas. En el servidor sigue disponible, puede cotizar y al reabrir la app vuelve a salir disponible.

## Comportamiento esperado

- `PATCH /api/operator/location` acepta `{ "available": false }` sin coordenadas. No cambia el punto guardado.
- Sin coordenadas, cualquier otro cuerpo responde 400 `VALIDATION_ERROR`. Una sola coordenada también.
- La app siempre envía el apagado. Muestra "No disponible" solo si el servidor lo acepta; si falla, avisa y el interruptor no cambia.
- Ponerse disponible desde el interruptor sigue exigiendo un punto.
- Crear el perfil disponible y sin punto no cambia.

## Escenarios

```gherkin
Escenario: apagar sin punto guardado
  Dado un operador disponible y sin punto, con el GPS negado
  Cuando apaga el interruptor
  Entonces la app envía PATCH /api/operator/location con available false
  Y el servidor lo guarda y la app muestra "No disponible"

Escenario: el servidor falla
  Dado el mismo operador
  Cuando apaga el interruptor y la petición falla
  Entonces ve "No se cambió su disponibilidad." y el interruptor sigue encendido

Escenario: encender sin coordenadas
  Cuando llega PATCH /api/operator/location con available true y sin coordenadas
  Entonces responde 400 VALIDATION_ERROR
```
