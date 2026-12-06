# 19 — Spec: flujo de punta a punta en la app

## ADDED

- REQ-FL-001 — `formatCop(n)` devuelve pesos enteros con punto como separador de miles y prefijo `$ ` (`50000` → `$ 50.000`; `0` → `$ 0`; negativos con signo). Un importe no entero se redondea.
- REQ-FL-002 — `paymentTarget(service)` devuelve `{ serviceId, paymentId }` solo si el servicio está ACTIVE y su `payment` está PENDING; si no, `null`.
- REQ-FL-003 — Tras aceptar una cotización la app lee el servicio; si `paymentTarget` existe navega a `Payment`, si no vuelve atrás. El detalle muestra "Ir a pagar" cuando `paymentTarget` existe.
- REQ-FL-004 — `canSimulatePayment(features, status)`: verdadero solo con el flag `pagoSimulado` y pago PENDING. Sin el flag no se pinta ningún botón de simulación.
- REQ-FL-005 — `PaymentScreen` simula con `POST /payments/:id/simulate { result: 'approved' | 'rejected' }`, lee el estado del `payment` de `GET /services/:id` y muestra `amount`, `commission` y `operatorAmount` del backend, sin recalcular.
- REQ-FL-006 — `canCompleteService(payment)` es verdadero solo con pago CONFIRMED.
- REQ-FL-007 — `ActiveServiceScreen` pide `GET /api/operator/services?status=ACTIVE`, muestra origen, destino y estado del pago y deshabilita "Marcar completado" si el pago no está confirmado. Con el flag `serviciosOperador` apagado muestra que la lista no está disponible.
- REQ-FL-008 — `GET /services/:id` incluye `operatorAmount` en `payment` para el dueño.

## Escenarios

1. `formatCop(50000)` = `$ 50.000`; `formatCop(1234567)` = `$ 1.234.567`.
2. Servicio ACTIVE con pago PENDING → destino de pago; con pago CONFIRMED, o servicio QUOTED → `null`.
3. Flag `pagoSimulado` apagado → sin botones de simulación; encendido y pago PENDING → ambos botones.
4. Pago PENDING o FAILED → "Marcar completado" deshabilitado; CONFIRMED → habilitado.
5. `GET /services/:id` del dueño trae `payment.operatorAmount`.
