# ADR-050: el operador queda libre si la reserva no se paga a tiempo

**Fecha:** 26 de diciembre de 2026 (#233); ajustado el mismo día (#234)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/serviceRelease.ts`, `backend/src/jobs/serviceExpiry.job.ts`, `POST /services/:id/withdraw`, `POST /quotes/:id/accept`, `backend/src/services/paymentSettlement.ts` y la columna `Payment.dueAt`

## Contexto

Desde #231, aceptar deja el servicio por confirmar con el operador apartado. Si el cliente no paga la reserva, nada lo soltaba: el operador seguía atado al servicio y la solicitud dejaba de recibir cotizaciones. El spec #227 da 10 minutos para pagar y deja al operador retirarse antes del pago.

## Decisión

- **La hora límite vive en el pago, `Payment.dueAt`.** Aceptar la fija en la hora de aceptar más `PAYMENT_DEADLINE_MINUTES` (10), que está en `shared` porque la app también la muestra. `GET /services/:id` la entrega dentro de `payment` al cliente y al operador asignado, también antes del pago, cuando el operador recibe la vista previa más el pago (ADR-021). `GET /services` la entrega como `paymentDueAt` solo en los servicios por confirmar (#238). Se calcula con `Date` en el backend, no con `NOW()` de Postgres, para que las pruebas controlen el reloj (ADR-041).
- **Liberar es una sola función, `releaseUnpaidService`.** La usan el barrido y el retiro. Bloquea el pago (`FOR UPDATE`), exige el servicio `AWAITING_PAYMENT` y lo mueve con `moveService` a `QUOTED` si hay cotizaciones de otros operadores o a `PENDING` si no. Quita el operador y la cotización aceptada, renueva `expiresAt` con `SERVICE_TIMEOUT_MINUTES`, deja el pago `FAILED` y borra la cotización del operador liberado.
- **El plazo vence con el barrido de ADR-024.** `releaseOverdueServices` corre antes de vencer las solicitudes, en el mismo intervalo. Libera los servicios por confirmar con el pago `PENDING` o `FAILED` y `dueAt` vencido o vacío. No toma el cerrojo de asesoría: cada liberación exige el estado de origen, así que dos réplicas no liberan dos veces.
- **El operador asignado se retira con `POST /services/:id/withdraw`.** Otro operador recibe 404 (ADR-022), igual que el mismo operador después de liberado, porque ya no está asignado. Con el servicio asignado que ya no está por confirmar (pagado o terminado), 409.
- **Ningún pago se confirma después de la hora límite.** Con la fila del pago bloqueada se exige `dueAt` posterior a la hora actual, aunque el barrido no haya pasado. Iniciar y simular responden 409 `PAYMENT_EXPIRED`, el reintento no reabre un pago vencido y un cobro aprobado que llega tarde queda por devolver (ADR-051).
- **Aceptar otra vez reutiliza el pago del servicio** (`upsert` por `serviceId`), con los importes de la cotización nueva, `PENDING` y una hora límite nueva.

## Consecuencias

- Orden de bloqueos: liberar toma el pago y luego el servicio, como cancelar. Confirmar toma cuentas, pago y servicio. Aceptar toma cuentas, servicio y pago, pero solo avanza desde `QUOTED`, cuando liberar ya no mueve el servicio.
- Liberar no bloquea las cuentas (ADR-026): saca el servicio de por confirmar, no lo pone ahí.
- Un `dueAt` vacío cuenta como vencido. Solo lo dejan una imagen anterior a #233, si se vuelve a ella, o un servicio que no pasó por la migración. El barrido los libera en su primera pasada.
- Un servicio por confirmar sin pago, que la migración de #231 pudo dejar, no se libera: el cliente lo puede cancelar.
- Un pago reabierto por una aceptación nueva conserva su `id`. Por eso el aviso nombra un intento con referencia y valor propios, y liberar cierra el que siga abierto (ADR-051).
- La migración de #233 dio 10 minutos desde el despliegue a los pagos abiertos de servicios por confirmar.
- Liberar avisa al cliente solo en el log (`payment_expired` u `operator_withdrew`, ADR-029).

## Alternativas descartadas

- Cancelar el servicio al vencer el plazo: el cliente tendría que pedir la grúa de nuevo.
- Guardar la hora límite en el servicio: el detalle por confirmar del operador (#232) solo deja pasar la vista previa y el pago.
- Calcular la hora límite con `NOW()` en Postgres: las pruebas no podrían fijar el reloj.
