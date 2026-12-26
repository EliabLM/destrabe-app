# Design — 244: pedir el tiempo estimado de llegada al cotizar

**Spec:** `docs/specs/244-tiempo-de-llegada/spec.md`. Sin migración.

## D1 — Rango en `shared`

`QUOTE_ARRIVAL_MIN_MINUTES` y `QUOTE_ARRIVAL_MAX_MINUTES` van junto a los límites del importe. `createQuoteSchema` los usa y la app los lee para la ayuda y los mensajes. La razón de los valores está en el ADR-054.

## D2 — La columna sigue admitiendo nulos

`Quote.estimatedMinutes` no cambia. La regla se aplica al cotizar, no al leer ni al aceptar. Los tipos de respuesta de la app conservan `number | null`.

## D3 — App

`minutesRangeMessage` en `lib/quoteAmount.ts`, igual que `amountRangeMessage`. `QuoteSheet` usa `Input` con `help` y `error`, como el importe. En `CreateQuoteInput` los minutos son obligatorios.

## Diferencias con el Design

O40 a O42 dibujan el campo sin asterisco ni ayuda, porque era opcional. Ahora lleva los dos, con el mismo estilo del importe.

## Despliegue

Una app anterior que no envíe los minutos recibe 400 y muestra "Revise los datos ingresados." La app se publica junto con el backend.
