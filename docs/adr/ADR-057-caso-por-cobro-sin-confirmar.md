# ADR-057: cada cobro por devolver abre su caso y bloquea el borrado de la cuenta

**Fecha:** 25 de diciembre de 2026 (#246)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/refundCases.ts`, `backend/src/services/paymentSettlement.ts`, `backend/src/jobs/serviceExpiry.job.ts`, `backend/src/services/accountDeletion.ts`, `DELETE /api/me`, `GET /api/me/refund-cases` y el enum `RefundCaseReason`

## Contexto

Un cobro aprobado que no confirma el servicio queda `REFUND_PENDING` (ADR-051), y una cancelación con devolución abre un `RefundCase` (ADR-055). Lo primero no tenía caso, así que había dos lugares donde buscar lo que se debe. Además, el cliente podía eliminar su cuenta con una devolución pendiente, y con ella se borra el teléfono para acordarla.

## Decisión

- **El caso se abre en la transacción que deja el intento `REFUND_PENDING`**, con la fila del pago bloqueada. Lleva el valor y la moneda recibidos, y el motivo del intento con el mismo nombre: `DUPLICATE`, `AMOUNT_MISMATCH`, `SERVICE_CHANGED` o `LATE`. `attemptId` es único: máximo un caso por intento.
- **Los intentos sin caso lo reciben en el barrido (ADR-024), no en la migración.** `openMissingRefundCases` es un solo `INSERT … SELECT` con `ON CONFLICT DO NOTHING`: corre al arrancar y en cada pasada, y repetirlo no duplica ni cambia casos. `createdAt` es la fecha de la última escritura del intento, para que el plazo no empiece de nuevo. Corre al final de la pasada: si falla, los operadores ya se liberaron.
- **Con una devolución pendiente, `DELETE /api/me` responde 409 `PENDING_REFUND`**, con `amount` desde #249 (ADR-061). Cuenta los casos `PENDING` de los servicios que pidió la persona y también los intentos `REFUND_PENDING` que aún no tienen caso. El operador del servicio no se bloquea.
- **Un aviso de pago bloquea siempre la cuenta del cliente (`FOR SHARE`) antes del pago**, también si el servicio ya no tiene operador, que es lo normal tras el vencimiento. Así se ordena con el borrado (ADR-026).
- **El cliente lee sus casos en `GET /api/me/refund-cases`**, paginado y con la identidad de la sesión (ADR-013). No exige el rol `CLIENT`, porque quien pasó a operador puede tener casos de antes. No lleva la nota, quién lo cerró ni la transacción. Desde #249 trae la fecha máxima, el tipo y la fecha del servicio (ADR-061).

## Consecuencias

- El correo del ADR-056 toma cualquier caso `PENDING` sin aviso, así que también avisa de estos, incluidos los de cobros anteriores al desplegar.
- Un cobro que llega después de eliminar la cuenta abre su caso, pero ya no hay teléfono: hay que ubicar a la persona con la transacción en el panel de la pasarela.
- El barrido no bloquea cuentas. No lo necesita: el borrado ve en una sola consulta el intento sin caso o el caso.
- Quien vuelva a la imagen anterior deja de abrir estos casos y de bloquear el borrado. Al regresar a esta, el barrido abre los que falten.
- Quien agregue un motivo a `RefundCaseReason` debe agregarlo a `refundCaseReasonSchema` en `shared`: si falta, el backend no compila.
- El intento sigue `REFUND_PENDING` cuando el caso está `DONE`. `refund` en `GET /services/:id` (ADR-051) no lo cuenta desde entonces (ADR-060).

## Alternativas descartadas

- Copiar los intentos en una migración: corre una vez, mientras la imagen anterior puede seguir recibiendo avisos.
- Un motivo único para los cuatro: el administrador no sabría si el pago fue tarde, doble o por otro valor.
- Bloquear el pago en el borrado: sería un segundo orden de bloqueos sin necesidad.
