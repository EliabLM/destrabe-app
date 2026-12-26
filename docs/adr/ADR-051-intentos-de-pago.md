# ADR-051: cada cobro es un intento y el que no confirma queda por devolver

**Fecha:** 26 de diciembre de 2026 (#234)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/paymentSettlement.ts`, `backend/src/services/paymentAttempts.ts`, `backend/src/services/paymentGateway.ts`, `backend/src/routes/payments.routes.ts` y la tabla `PaymentAttempt`

## Contexto

Hay un `Payment` por servicio y conserva su `id` al reintentar y al aceptar otra cotización (ADR-050). El aviso de la pasarela nombraba ese pago, así que uno tardío podía confirmar otra aceptación con otro importe. Un cobro aprobado después de cancelar o de vencer el plazo respondía 200 y no dejaba rastro.

## Decisión

- **Cada cobro es una fila de `PaymentAttempt`** con referencia única, valor y moneda. Ningún código cambia esos tres datos después de crearla. Lo que llega en el aviso se guarda aparte, en `transactionId`, `receivedAmount` y `receivedCurrency`.
- **Un solo intento abierto por pago.** `POST /payments/:id/init` reutiliza el abierto y solo crea otro si el anterior terminó. Si el valor del abierto ya no es el de la reserva, lo cierra y crea otro. Los intentos se crean con la fila del pago bloqueada, así dos inicios simultáneos reciben el mismo.
- **El aviso nombra el intento por su referencia** y trae transacción, valor, moneda y resultado. Confirma si el intento está abierto, el valor y la moneda coinciden, el plazo no venció y el servicio sigue por confirmar con las cuentas vigentes.
- **Un cobro aprobado que no confirma queda `REFUND_PENDING`** con su motivo: `DUPLICATE`, `AMOUNT_MISMATCH`, `SERVICE_CHANGED` o `LATE`. No cambia el pago ni el servicio, y la respuesta es 200, porque el aviso quedó guardado. Sale en el log como `payment_refund_pending`, sin datos personales (ADR-018).
- **El mismo aviso repetido no cambia nada.** Un intento cobrado se reconoce por su `transactionId`. Otra transacción aprobada con la misma referencia es otro cobro: queda en una fila propia, con referencia `<referencia>:<transacción>`.
- **Cancelar y liberar cierran el intento abierto (`CLOSED`)** en la misma transacción. Una aprobación posterior queda por devolver.
- **Un rechazo solo cierra un intento abierto.** El de un intento que ya terminó no toca el pago, que puede ser de otra aceptación.
- **El pago simulado abre y cierra su intento en una transacción.** Con dos, el barrido o una cancelación podrían quedar en medio.

## Consecuencias

- Todo cambio de un intento toma antes la fila del pago, en el orden de ADR-023: cuentas, pago y servicio. Quien agregue otro debe hacer lo mismo.
- Una aprobación de un intento ya rechazado no reabre el pago, aunque el plazo siga vigente: queda por devolver.
- Con el valor equivocado, el pago sigue `PENDING` y el cliente puede abrir otro intento mientras no venza el plazo.
- Un cobro aprobado con una referencia desconocida no tiene un pago al cual asociarse: responde 404 y solo queda en el log, como `payment_unknown_reference`.
- Los valores van en pesos enteros. Una pasarela que use centavos los convierte antes de entregar el aviso.
- Los pagos anteriores a #234 no tienen intentos. La migración no los inventa.
- La imagen anterior no cierra intentos al cancelar o liberar. Si se vuelve a ella y luego a esta, un intento de otra aceptación que siga abierto confirma solo si su valor es el de la reserva actual.
- El cliente ve en `GET /services/:id` un campo `refund` con la suma en pesos de los cobros `REFUND_PENDING` y si todos llegaron después de la hora límite (#238). Compara la fecha del intento con el `dueAt` actual, no el motivo: tras el barrido el motivo es `SERVICE_CHANGED`. Si el cliente ya aceptó otra cotización, la hora límite es la nueva y el aviso deja de decir que llegó tarde. Un cobro en otra moneda no aparece. El operador no recibe el campo.
- Una cancelación con devolución de un servicio pagado no usa `REFUND_PENDING`: abre un caso de devolución (`RefundCase`, ADR-055) y deja el intento `APPROVED`. Un cobro `REFUND_PENDING` también abre su caso, en la misma transacción (ADR-057). La lista del administrador y el cierre están en el ADR-060; `refund` deja de contar los cobros con la devolución hecha.

## Alternativas descartadas

- Guardar la referencia en `Payment`: el intento anterior se pierde al crear el siguiente.
- Dejar los cobros sin confirmar solo en el log: no sirve para gestionar devoluciones.
- Responder un error al aviso que no confirma: la pasarela lo repetiría sin que el resultado cambie.
