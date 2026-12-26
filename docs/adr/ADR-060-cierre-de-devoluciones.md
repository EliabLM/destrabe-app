# ADR-060: el administrador consulta y cierra las devoluciones

**Fecha:** 25 de diciembre de 2026 (#247)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/adminRefundCases.ts`, `backend/src/routes/admin.routes.ts`, `GET /api/admin/refund-cases`, `POST /api/admin/refund-cases/:id/close`, `GET /services/:id` y `shared/src/businessDays.ts`

## Contexto

Las devoluciones se hacen a mano, por fuera de la app (ADR-055). El administrador necesita saber a quién, cuánto y hasta cuándo devolver, y dejar constancia. Al cliente se le prometen 3 días hábiles.

## Decisión

- **Quien no es administrador recibe 404** (ADR-022), y el rol se revisa antes de validar la petición. Sin sesión, 401. El cierre vuelve a leer el rol dentro de la transacción, como ADR-028, con la fila del administrador bloqueada (`FOR SHARE`).
- **Dos listas, según `status`:** las pendientes (por defecto), de la más antigua a la más nueva, y las hechas, al revés. Las dos se ordenan por la fecha de apertura del caso y usan el índice `[status, createdAt]`.
- **Cada caso trae el teléfono del cliente, no su nombre ni su ubicación.** De Wompi trae la transacción y la referencia que conoce la pasarela: la de un segundo cobro sale sin el sufijo `:<transacción>` que agrega el ADR-051.
- **Los reportes se cuentan al consultar, desde `NoShowReport`** (ADR-058): los que hizo el cliente y los que recibió el operador asignado hoy al servicio. Sin operador asignado, `operatorReports` es `null`.
- **La fecha máxima (`dueDate`) se calcula, no se guarda:** el tercer día hábil después del día de apertura en Colombia. No cuentan sábados, domingos ni festivos. `refundDueDate` está en `shared` y calcula los 19 festivos por regla: seis fijos, ocho que pasan al lunes y cinco que dependen de la Pascua. Incluye el 9 de julio (Ley 2578 de 2026).
- **Cerrar es un cambio condicionado** (ADR-023): bloquea el pago y pasa el caso a `DONE` solo si sigue `PENDING`, con el administrador, la hora y la nota. Repetirlo responde 200 con el caso como quedó la primera vez. Ninguna ruta lo reabre.
- **El pago pasa de `CONFIRMED` a `REFUNDED` solo si el caso es del cobro que confirmó el servicio:** su intento está `APPROVED`, o el caso no tiene intento (pagos anteriores a #234). Los casos de cobros `REFUND_PENDING` (ADR-051) no cambian el pago.
- **La nota es opcional**, de hasta 500 caracteres. El backend no revisa si trae datos bancarios; la pantalla debe advertirlo (#251).
- **`refund` en `GET /services/:id` no cuenta los intentos con el caso `DONE`.** El intento sigue `REFUND_PENDING`.

## Consecuencias

- Con el pago `REFUNDED`, el cliente deja de ver los datos del operador, porque la reserva ya no cuenta como pagada (ADR-021). El operador dejó de ver los del cliente desde la cancelación (#250) y sigue recibiendo `cancelledAt`, `cancelledBy` y `noShowReport`.
- Si otro operador aceptó después de un cobro tardío, `operatorReports` es del operador actual, no del que estaba cuando se cobró.
- Un caso cerrado por error se corrige con un SQL revisado.
- Si cambia la ley de festivos hay que cambiar `businessDays.ts`. La fecha máxima de los casos ya abiertos cambia con ella. Los años anteriores a 2027 también usan la regla del 9 de julio.
- El log registra `refund_case_closed` con ids, sin la nota.

## Alternativas descartadas

- Guardar la fecha máxima en el caso: pide una migración y llenar los casos existentes.
- Responder 409 al repetir el cierre: un reintento por mala red parecería un fallo.
- Una librería de festivos: una dependencia más para una regla corta.
