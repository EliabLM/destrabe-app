# Propuesta — 60: cotizar con importe entero en COP y validar el rango

**Issue:** #60 (DCC-25) · **Rama:** `feature/60-app-importe-cotizacion` · **Depende de:** #36, #59

## Por qué

Desde #59 el backend solo acepta cotizaciones con pesos COP enteros entre `QUOTE_AMOUNT_MIN_COP` y `QUOTE_AMOUNT_MAX_COP`, y responde 200 al reemplazar y 409 `OPERATOR_NOT_AVAILABLE` si el operador no está disponible. La app envía `parseFloat(amount)` (admite decimales) y no distingue esas respuestas.

## Qué cambia

- El campo de importe solo admite dígitos y la app envía un entero.
- Antes de llamar a la API se valida el rango con las constantes de `@destrabe/shared`; si falla, se muestra el mínimo y el máximo en pesos.
- `createQuote` informa si la cotización reemplazó a otra (200) o es nueva (201), y el aviso lo dice.
- El 409 `OPERATOR_NOT_AVAILABLE` muestra un mensaje en español.

## Fuera de alcance

Formato de moneda en tarjetas y detalle (#19), mensajes de error generales (#22) y el backend.

## Rollback

Revertir el PR. Sin migración.
