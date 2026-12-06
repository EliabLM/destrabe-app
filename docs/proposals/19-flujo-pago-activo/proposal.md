# Propuesta — 19: flujo de punta a punta (pago simulado y servicio activo)

**Issue:** #19 (DCC-12) · **Rama:** `feature/19-flujo-pago-activo` · **Depende de:** #16, #17, #18 (cerrados)

## Por qué

El backend ya permite cerrar el ciclo (pago simulado #16, servicios del operador #17), pero la app no navega a `Payment` tras aceptar, no sabe confirmar un pago simulado y la pestaña "Activo" del operador nunca muestra nada (DES-A12 y DES-A13, parte app).

## Qué cambia

- Tras aceptar una cotización, la app navega a `Payment`; desde el detalle, un servicio ACTIVE con pago PENDING muestra "Ir a pagar".
- `PaymentScreen` ofrece "Simular pago aprobado" / "Simular rechazo" solo con `useFeature('pagoSimulado')`, con el texto "Pago de demostración, no se cobra dinero". Muestra `amount`, `commission` y `operatorAmount` tal como los manda el backend.
- Importes en COP enteros con separador de miles (`$ 50.000`), con una función pura.
- `ActiveServiceScreen` usa `GET /api/operator/services?status=ACTIVE`, muestra origen/destino y estado del pago, y habilita "Marcar completado" solo con pago CONFIRMED.
- Backend (mínimo): `GET /services/:id` añade `operatorAmount` al `payment` para que la app no lo recalcule.

## Alternativas descartadas

- Calcular la comisión en la app: la fija el backend al aceptar.
- Un flag nuevo para este flujo: no se crean flags hasta tener clientes pagos; se usan los existentes (`pagoSimulado`, `serviciosOperador`).

## Fuera de alcance

Ubicación (DCC-13), mensajes de error generales (DCC-15), pasarela real. Sin migración.

## Rollback

Revertir el PR.
