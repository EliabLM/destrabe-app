# ADR-012: la comisión se calcula solo en el backend

**Fecha:** 7 de diciembre de 2026 (#137)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/commission.ts`, `GET /quotes/estimate` y toda pantalla que muestre la comisión o el neto del operador

## Contexto

El operador necesita ver cuánto recibe antes de enviar la cotización. Si la app calculara la comisión, tendría una copia de la tasa y podría mostrar un valor distinto del que se paga.

## Decisión

La tasa y el cálculo viven solo en el backend. La app pide el estimado a `GET /quotes/estimate` y muestra la respuesta. El estimado y el pago usan la misma función.

## Consecuencias

- Cambiar la tasa no exige publicar otra versión de la app.
- Ver el estimado necesita conexión.
