# Design — 60: cotizar con importe entero en COP y validar el rango

**Spec:** `docs/specs/60-app-importe-cotizacion/spec.md`. Sin migración ni cambios de backend.

## D1 — Helper puro `app/src/lib/quoteAmount.ts`

- `digitsOnly(text)`: quita lo que no es dígito (para el `onChangeText`).
- `parseAmount(text)`: entero o `null`.
- `formatCOP(n)`: `Intl.NumberFormat('es-CO')` con prefijo `$`.
- `amountRangeMessage(n)`: mensaje o `null`, con las constantes de `@destrabe/shared`.
- `quoteErrorMessage(err)`: mensaje del 409 `OPERATOR_NOT_AVAILABLE` o `null`.
- `quoteSuccessMessage(replaced)`: título y texto del aviso.

## D2 — `createQuote`

Devuelve `CreateQuoteResponse & { replaced: boolean }` con `replaced = res.status === 200`.

## D3 — Pantalla

`NearbyServicesScreen` usa el helper: `onChangeText` limpia a dígitos, `keyboardType="number-pad"`, valida y envía `parseAmount`.

## Pruebas

Vitest sin render, en `backend/__tests__/` como las demás pruebas de `app/src/lib` (`quotes.accept.mobile.test.ts`).
