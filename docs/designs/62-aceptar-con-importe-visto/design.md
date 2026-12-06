# Design — 62: aceptar la cotización con el importe que el cliente vio

**Spec:** `docs/specs/62-aceptar-con-importe-visto/spec.md`. Sin migración Prisma.

## D1 — Schema compartido

`acceptQuoteSchema = z.object({ expectedAmount: copAmountSchema }).strict()` en `shared/src/schemas/service.schema.ts`; reutiliza `copAmountSchema` de `inputBounds.schema.ts`.

## D2 — Comparación en la transacción

En `quotes.routes.ts`, tras `service.updateMany` (que toma el bloqueo de la fila del servicio, igual que el `FOR UPDATE` de re-cotizar) se relee el importe. Si `current.amount !== expectedAmount` se lanza `QuoteChangedError` (409, `code: 'QUOTE_CHANGED'`, `amount`) antes de crear el pago; al lanzar dentro de `$transaction` se revierte el paso a `ACTIVE`.

## D3 — Cuerpo del 409

`errorHandler` solo emite `{ error, code }`. Para incluir `amount`, el handler de la ruta captura `QuoteChangedError` y responde `{ error, code, amount }` directamente.

## D4 — App

`apiQuotes.acceptQuote(quoteId, expectedAmount)`. `ServiceDetailScreen.handleAccept` recibe el importe del ítem; ante 409 con `code === 'QUOTE_CHANGED'` refresca (`fetchServiceAndQuotes`) y muestra "El operador cambió el precio" con el importe nuevo formateado. La extracción del importe y del mensaje vive en una función pura de `apiQuotes.ts` para probarla sin renderizar.

## Pruebas

Unitarias con Prisma simulado (`quotes.routes.test.ts`), schema (`quotes.schema.test.ts`), y de BD (`db/quotes.lifecycle.test.ts` y `db/transitions.concurrency.test.ts` para la carrera). La BD necesita PostGIS: corre en la CI (`npm run test:db`).
