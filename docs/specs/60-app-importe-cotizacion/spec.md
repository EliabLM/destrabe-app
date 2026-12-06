# Spec — 60: cotizar con importe entero en COP y validar el rango

**Basado en:** `docs/proposals/60-app-importe-cotizacion/proposal.md` · **Capability:** `quote-creation` (app)

## REQ-CI-001: el importe es un entero

- El texto del campo se reduce a sus dígitos (se quitan separadores de miles, puntos, comas, espacios y letras).
- El importe enviado es ese texto como entero; sin dígitos no hay importe.

## REQ-CI-002: rango validado antes de enviar

- El rango sale de `QUOTE_AMOUNT_MIN_COP` y `QUOTE_AMOUNT_MAX_COP` de `@destrabe/shared`.
- Fuera de rango: mensaje con el mínimo y el máximo en pesos y sin llamada a la API.

```gherkin
Escenario: separadores de miles
  Cuando el operador escribe "50.000"
  Entonces el importe es 50000

Escenario: fuera de rango
  Cuando el importe es 9999 o 2000001
  Entonces el mensaje dice "entre $10.000 y $2.000.000" y no se llama a la API
```

## REQ-CI-003: 200 reemplaza, 201 crea

- `createQuote` trata 200 y 201 como éxito y devuelve `replaced: true` solo con 200.
- Con `replaced` el aviso dice que la cotización se actualizó; si no, que se envió.

## REQ-CI-004: operador no disponible

- 409 `OPERATOR_NOT_AVAILABLE` → "Debes marcarte como disponible para cotizar." Otros errores conservan el mensaje actual.
