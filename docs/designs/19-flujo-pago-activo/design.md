# 19 — Diseño: flujo de punta a punta en la app

- **Lógica pura (`app/src/lib/paymentFlow.ts`):** `formatCop`, `paymentTarget`, `canSimulatePayment`, `canCompleteService`. Sin imports de React Native, así se prueban con Vitest como el resto de la lógica de la app (`backend/__tests__/*.mobile.test.ts`).
- **API (`apiPayments.ts`, `apiOperatorServices.ts`):** `simulatePayment(paymentId, result)`, `getPayment(serviceId)` con `amount`, `commission`, `operatorAmount`, y `listActiveOperatorServices()` que valida con `listOperatorServicesResponseSchema` de shared.
- **Pantallas:** `ServiceDetailScreen` (navega a `Payment` tras aceptar y muestra "Ir a pagar"), `PaymentScreen` (rama simulada con `useFeature('pagoSimulado')`; la rama MercadoPago existente queda igual cuando el flag está apagado), `ActiveServiceScreen` (endpoint del operador). `QuoteCard` y el detalle usan `formatCop`.
- **Backend:** `select` de `payment` en `GET /services/:id` suma `operatorAmount`.
- **Sin flags nuevos:** se usan `pagoSimulado` y `serviciosOperador`.
- **Verificación:** pruebas de la lógica pura y del contrato de API; recorrido manual descrito en el PR.
