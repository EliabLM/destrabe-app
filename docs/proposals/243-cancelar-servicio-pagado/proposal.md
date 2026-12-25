# Propuesta — 243: cancelar un servicio pagado con las reglas de devolución

**Issue:** #243 · **Spec padre:** #228 · **Rama:** `feature/243-cancelar-servicio-pagado`

## Por qué

Un servicio activo ya tiene la reserva pagada y hoy no se puede cancelar (ADR-023). Si el operador no puede ir, el cliente queda sin grúa y sin forma de recuperar la reserva. Si el cliente cambia de planes, tampoco puede soltar al operador.

## Qué cambia

- El cliente dueño y el operador asignado pueden cancelar un servicio activo.
- El backend decide si se devuelve la reserva: completa si cancela el operador; completa si cancela el cliente hasta 5 minutos después de confirmado el pago; ninguna después.
- Una consulta previa dice si habrá devolución, de cuánto y hasta cuándo. La cancelación lleva lo que la persona vio; si la regla cambió, responde un conflicto y no cancela (como el importe de la cotización, ADR-011).
- Si hay devolución, se crea un caso de devolución en la misma transacción: valor, motivo, estado y fechas, sin datos bancarios. Queda pendiente; nadie mueve dinero desde la app.
- El servicio cancelado guarda quién lo canceló y cuándo, y no vuelve a recibir cotizaciones.
- El pago guarda la hora en que se confirmó, base de la ventana de 5 minutos.
- Migración aditiva: la tabla de casos, dos enums y columnas nulas en `Payment` y `Service`.

## Alternativas descartadas

- Cancelar por `PATCH /services/:id/status`: no lleva lo que la persona vio sobre la devolución ni devuelve el caso.
- Marcar el intento aprobado como `REFUND_PENDING`: ese estado significa un cobro que no confirmó (ADR-051) y el pago sí confirmó el servicio. El caso es el rastro de lo que se debe.
- Contar los 5 minutos desde `Payment.updatedAt`: cualquier escritura futura en el pago movería la ventana.

## Fuera de alcance

Reportar que el operador no llegó (#245), casos para pagos tardíos o dobles y el bloqueo del borrado de cuenta (#246), la lista y el cierre del administrador (#247), el correo (#248) y las pantallas (#249 a #251). No se llama a Wompi ni se devuelve dinero real.

## Rollback

La imagen anterior ignora la tabla y las columnas nuevas: un servicio cancelado sigue cancelado y sus casos quedan en la tabla. Con ella, un servicio activo vuelve a no poder cancelarse y los pagos que confirme no guardan `confirmedAt`; al volver a esta versión, esos pagos usan su `updatedAt` como hora de confirmación. Quitar la tabla y las columnas exige un SQL revisado aparte.
