# Design — 249: pantallas del cliente para cancelar, reportar y ver su devolución

**Spec:** `docs/specs/249-pantallas-cliente-cancelar/spec.md`. Pantallas: C80 a C94.

## D1 — Fecha máxima

Sale de `refundDueDate`, en `shared/src/businessDays.ts`. La escribió #247 para la lista del administrador; esta rama trae sus dos commits para no repetirla. Devuelve un día `AAAA-MM-DD`, no una hora: así la fecha no cambia con la zona del teléfono.

## D2 — Backend

- `refundCases.ts`: una sola función arma lo que ve el cliente; la usan la lista y el detalle.
- `services.routes.ts`: el detalle lee los casos en la rama del dueño, aparte de la consulta que comparte con el operador.
- `accountDeletion.ts`: `PendingRefundError` lleva `amount` en `details`.

## D3 — App

- `apiRefunds.ts`: consultar y confirmar la cancelación, consultar y enviar el reporte, y listar casos.
- `ActiveServiceView`: la vista del servicio pagado. Pide una vez `refundableUntil` y `reportableFrom`, que no cambian, y reintenta cada 5 segundos si falla. Las cuentas usan `useCountdown` y la hora del servidor (ADR-034). La cuenta solo informa: al tocar "Cancelar servicio" se consulta la regla otra vez.
- `CancelledServiceView`: la vista del servicio que se canceló después de pagar. Se reconoce por `cancelledBy`, que solo escriben esas dos vías (ADR-055).
- `RefundCard`: la devolución en el detalle.
- `RefundsScreen`: la lista. La pestaña Cuenta del operador pasa a tener su propia pila para poder abrirla.
- `SupportButton` y `support.ts`: el enlace de WhatsApp. #250 los puede usar.

## Pruebas

- Unitarias: días hábiles y festivos, enlace de WhatsApp, formato de fechas.
- Rutas y base: los campos nuevos y que el operador no los recibe.
- Pantalla con la red simulada (ADR-039): cada pantalla de C80 a C94.
