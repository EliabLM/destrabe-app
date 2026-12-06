# Propuesta — 81: reintentar el pago o cancelar tras un rechazo

**Issue:** #81 (DCC-34) · **Rama:** `feature/81-reintentar-pago` · **Depende de:** #16

## Por qué

Con #16, un pago rechazado (simulado o por webhook) queda `FAILED`, que es terminal, y el servicio sigue `ACTIVE`. El operador no puede completarlo (409 `PAYMENT_PENDING`) y el cliente no puede volver a pagar ni cancelar. El servicio queda bloqueado para siempre.

## Qué cambia

- Nuevo `POST /payments/:id/retry`: el cliente dueño reabre un pago `FAILED` (vuelve a `PENDING`, mismo importe y comisión). Después usa `init` y `simulate` como siempre.
- `PATCH /services/:id/status` con `CANCELLED` acepta un servicio `ACTIVE` cuyo pago no esté `CONFIRMED`, pedido por el cliente dueño o el operador asignado.
- Ambos detrás del flag nuevo `reintentoPago`.

## Alternativas descartadas

- Crear un pago nuevo por reintento: `Payment.serviceId` es único, exigiría migración y un servicio con varios pagos. Reabrir el mismo pago no cambia el esquema y conserva el importe acordado.
- Reintentar con `init` sobre `FAILED`: `init` sobre `PENDING` es la primera iniciación válida; mezclar ambos hace ambiguo el 409 por `PENDING`.

## Fuera de alcance

Pantallas de la app (#19 o un issue aparte) y MercadoPago real (#27).

## Rollback

Revertir el PR. Sin migración.
