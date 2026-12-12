# ADR-012: la comisión se calcula solo en el backend

**Fecha:** 7 de diciembre de 2026 (#137)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/commission.ts`, `GET /quotes/estimate`, la aceptación, el inicio y el reintento del pago, y toda pantalla que muestre la comisión o el neto del operador

## Contexto

El operador necesita ver cuánto recibe antes de enviar la cotización. Si la app calculara la comisión, tendría una copia de la tasa y podría mostrar un valor distinto del que se paga.

## Decisión

La tasa y el cálculo viven solo en el backend. La app pide el estimado a `GET /quotes/estimate` y muestra la respuesta. El estimado y el pago usan la misma función.

El importe, la comisión y el neto se fijan al aceptar la cotización y no se recalculan después (#15). Iniciar o reintentar el pago usa los valores guardados.

## Consecuencias

- Cambiar la tasa no exige publicar otra versión de la app.
- Un cambio de `PAYMENT_COMMISSION_RATE` solo afecta las aceptaciones nuevas.
- Ver el estimado necesita conexión.
