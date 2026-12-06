# Spec — 62: aceptar la cotización con el importe que el cliente vio

**Basado en:** `docs/proposals/62-aceptar-con-importe-visto/proposal.md` · **Capability:** `quote-acceptance` (modificada)

## REQ-AI-001: el accept exige el importe esperado

`POST /quotes/:id/accept` con cuerpo `{ "expectedAmount": <entero COP> }`.

- `expectedAmount` es obligatorio, entero y está entre `QUOTE_AMOUNT_MIN_COP` y `QUOTE_AMOUNT_MAX_COP`. Si falta o no cumple: 400 `VALIDATION_ERROR`.
- Si coincide con el importe guardado: 200 como hoy (servicio `ACTIVE` y pago por ese importe).

## REQ-AI-002: importe distinto → 409 `QUOTE_CHANGED`

- La comparación ocurre dentro de la transacción que bloquea el servicio, al releer el importe de la cotización.
- Si difiere: 409 `{ error, code: "QUOTE_CHANGED", amount }` con el importe actual. No se crea el pago y el servicio sigue `QUOTED` (la transacción se revierte).
- Si la cotización se reemplaza a la vez que se acepta, solo hay dos resultados: se acepta con el importe visto, o 409 `QUOTE_CHANGED`. Nunca un pago con un importe distinto del esperado.

```gherkin
Escenario: importe correcto
  Dado un servicio QUOTED con una cotización de 50000
  Cuando el cliente acepta con expectedAmount 50000
  Entonces el servicio queda ACTIVE y el pago es de 50000

Escenario: importe viejo
  Dado que el operador reemplazó la cotización de 50000 por 80000
  Cuando el cliente acepta con expectedAmount 50000
  Entonces responde 409 QUOTE_CHANGED con amount 80000
  Y no hay pago y el servicio sigue QUOTED

Escenario: reemplazo y aceptación simultáneos
  Cuando el operador cotiza 80000 mientras el cliente acepta con 50000
  Entonces o el pago es de 50000 o la respuesta es 409 QUOTE_CHANGED; nunca un pago de 80000

Escenario: cuerpo sin expectedAmount o fuera de límites → 400
```

## REQ-AI-003: la app envía el importe mostrado

- `acceptQuote(quoteId, expectedAmount)` manda el importe de la cotización que el cliente tocó.
- Ante 409 `QUOTE_CHANGED`, la app refresca las cotizaciones y avisa en español con el precio nuevo (`amount` de la respuesta). No navega al pago.
