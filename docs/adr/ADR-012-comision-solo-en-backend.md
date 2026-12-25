# ADR-012: la comisión se calcula solo en el backend

**Fecha:** 7 de diciembre de 2026 (#137)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/commission.ts`, `GET /quotes/estimate`, `GET /services/:id/quotes`, la aceptación, el inicio y el reintento del pago, y toda pantalla que muestre la comisión o el neto del operador

## Contexto

El operador necesita ver cuánto recibe antes de enviar la cotización. Si la app calculara la comisión, tendría una copia de la tasa y podría mostrar un valor distinto del que se paga.

## Decisión

La tasa y el cálculo viven solo en el backend. La app del operador pide el estimado a `GET /quotes/estimate` y muestra la respuesta. El porcentaje que lee el operador al cotizar sale de dividir la comisión entre el importe de esa respuesta (#239). El cliente recibe la reserva y el pago directo de cada cotización en `GET /services/:id/quotes`, como `commission` y `operatorAmount` (#238). El estimado, esa lista y el pago usan la misma función.

El importe, la comisión y el neto se fijan al aceptar la cotización y no se recalculan después (#15). Iniciar o reintentar el pago usa los valores guardados.

## Consecuencias

- Cambiar la tasa no exige publicar otra versión de la app.
- Un cambio de `PAYMENT_COMMISSION_RATE` solo afecta las aceptaciones nuevas. Si cambia entre que el cliente ve la lista y acepta, la reserva que se fija es la de la tasa nueva, y el cliente la ve en la pantalla de pago.
- Ver el estimado necesita conexión.
