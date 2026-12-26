# Spec — 244: pedir el tiempo estimado de llegada al cotizar

**Basado en:** `docs/proposals/244-tiempo-de-llegada/proposal.md` · **Capability:** `quote-creation` (modificada)

## REQ-TL-001: la API exige el tiempo

- `POST /services/:id/quotes` exige `estimatedMinutes`: un entero entre `QUOTE_ARRIVAL_MIN_MINUTES` (5) y `QUOTE_ARRIVAL_MAX_MINUTES` (120).
- Si falta, no es entero o está fuera del rango: 400 `VALIDATION_ERROR` y no se guarda nada.
- Al reemplazar una cotización también se exige.

## REQ-TL-002: la app lo pide y explica para qué se usa

- El campo se llama "Minutos estimados de llegada \*".
- La ayuda dice: "Entre 5 y 120, desde que el cliente paga la reserva. Si no llega, el cliente podrá reportarlo 15 minutos después de ese tiempo."
- Con menos de 5: "El tiempo mínimo es de 5 minutos." Con más de 120: "El tiempo máximo es de 120 minutos."
- "Enviar cotización" se habilita solo con el importe y los minutos dentro de su rango.

## REQ-TL-003: las cotizaciones anteriores siguen funcionando

- Una cotización guardada sin minutos, o con minutos fuera del rango, se lista y se acepta como antes.
- Sin el dato, la app no muestra un tiempo de llegada.

## Escenarios

```gherkin
Escenario: cotizar sin el tiempo
  Cuando el operador envía una cotización sin estimatedMinutes
  Entonces responde 400 y no se guarda la cotización

Escenario: los límites
  Cuando el operador envía 5 o 120 minutos
  Entonces la cotización se guarda
  Cuando envía 4 o 121
  Entonces responde 400

Escenario: aceptar una cotización anterior sin el tiempo
  Dado una cotización guardada sin estimatedMinutes
  Cuando el cliente la acepta
  Entonces el servicio queda por confirmar
```
