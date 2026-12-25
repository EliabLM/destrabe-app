# ADR-053: el backend consulta el pago en Wompi sin esperar el aviso

**Fecha:** 27 de diciembre de 2026 (#237); ajustado en la revisión de #267
**Estado:** Aceptado
**Aplica a:** `backend/src/services/paymentCheck.ts`, `backend/src/jobs/paymentCheck.job.ts`, `backend/src/jobs/periodic.ts`, `backend/src/server.ts`, `backend/src/services/wompiGateway.ts`, `GET /payments/return/:reference`, `backend/src/bootstrap.ts` y la columna `PaymentAttempt.checkedAt`

## Contexto

Si la primera entrega del aviso de Wompi falla, Wompi la reintenta a los 30 minutos, 3 horas y 24 horas. El plazo para pagar es de 10 minutos (ADR-050). La documentación de Wompi publica `GET /v1/transactions/{id}`, que solo responde con la llave privada (`prv_test_` o `prv_prod_`), y una `redirect-url` del checkout que recibe `?id=<transacción>`. Advierte que la redirección no sirve para validar un pago. La búsqueda por referencia, `GET /v1/transactions?reference=…`, no aparece en sus páginas públicas.

## Decisión

- **La vuelta del checkout llega al backend.** Con Wompi, la dirección del checkout lleva `redirect-url` = `BETTER_AUTH_URL` sin la barra final + `/payments/return/<referencia del intento>`. `GET /payments/return/:reference` no pide sesión y responde siempre 200 con la misma página, que pide volver a la app. No dice nada del pago y responde antes de consultar: la consulta sigue en segundo plano, y al apagar `server.ts` espera las que estén en curso (`waitForBackgroundChecks`) antes de cerrar Prisma.
- **Lo que trae el navegador solo dispara la consulta.** Con el `id`, el backend pide esa transacción a Wompi; sin él, la busca por la referencia. Una transacción con otra referencia se ignora. El estado, el valor y la moneda salen de la respuesta de Wompi y pasan por `settleNotice`, como un aviso (ADR-051). Si la respuesta trae varias transacciones de la referencia, las aprobadas se aplican primero: un rechazo anterior en el mismo checkout no convierte en devolución un pago hecho a tiempo. Un `id` que no cumple `[A-Za-z0-9-]{1,64}`, una referencia desconocida y el stub no consultan nada.
- **Antes de vencer el plazo se consultan los intentos abiertos.** Con Wompi, `startServer` arranca un proceso de fondo cada 15 segundos. En cada pasada toma hasta 50 intentos (`SWEEP_CHECK_BATCH`): primero los `PENDING` sin transacción con `dueAt` posterior a la hora actual, del plazo más próximo al más lejano, y con el cupo que quede los de la ventana tardía.
- **La pasada sigue consultando un rato después del plazo.** Durante `LATE_CHECK_WINDOW_MS` (30 minutos) después de `dueAt` consulta los intentos `PENDING` o `CLOSED` sin transacción, como mucho una vez cada `LATE_CHECK_INTERVAL_MS` (2 minutos). Un pago aprobado al final del plazo, sin aviso ni vuelta, queda así pendiente de devolución por `settleNotice` sin esperar el reintento del aviso.
- **Concurrencia acotada y corte al apagar.** La pasada corre hasta `PAYMENT_CHECK_CONCURRENCY` (5) consultas a la vez. `startPeriodicJob` entrega a cada pasada una señal que `stop()` aborta: la pasada deja de tomar intentos y la llamada a Wompi en curso se corta (`AbortSignal.any` con el tiempo límite). `server.ts` detiene el proceso en `steps`, antes de cerrar Prisma.
- **Un intento se consulta como mucho una vez por intervalo**: 5 segundos desde la página, 30 desde la pasada antes del plazo y 2 minutos después. Antes de llamar a Wompi, el backend bloquea la fila del pago (orden de ADR-051) y marca `checkedAt` con la hora de esa consulta, no la del inicio de la pasada, solo si el intento no tiene transacción y está `PENDING` o `CLOSED`. El dato vive en Postgres, así que el límite vale con varias réplicas.
- **Liberar no espera a Wompi.** El barrido de ADR-050 es otro proceso y no consulta. Cada llamada a Wompi tiene 5 segundos de tiempo límite. Un fallo deja `payment_check_failed` en el log con la referencia y el motivo, sin llaves, y la página responde igual.
- **La consulta usa `WOMPI_PRIVATE_KEY`**, obligatoria con Wompi y del mismo ambiente que las otras tres llaves (ADR-052). Su prefijo elige `https://sandbox.wompi.co/v1` o `https://production.wompi.co/v1`.

## Consecuencias

- Una transacción `PENDING` en Wompi no cambia nada; el proceso de fondo la vuelve a consultar hasta 30 minutos después de la hora límite.
- Un intento cerrado por liberar o cancelar se puede consultar desde la página: un cobro aprobado que se conozca así queda por devolver, como con un aviso tardío (ADR-051).
- Si Wompi no responde, el operador queda libre a la hora límite y un cobro aprobado que se conozca después, por la pasada tardía o por el aviso, queda por devolver. Pasada la ventana de 30 minutos, solo el aviso lo registra.
- Un intento cerrado al cambiar el valor de la reserva o al cancelar también entra en la ventana tardía: un cobro aprobado en él queda por devolver.
- Para disparar una consulta hay que conocer la referencia, que es aleatoria y solo va en la dirección del checkout del cliente. Aun así, la página no revela nada, responde lo mismo y en el mismo momento con una referencia abierta o desconocida, y cada intento se consulta como mucho una vez cada 5 segundos.
- Si la búsqueda por referencia no funciona en Wompi, el proceso de fondo deja `payment_check_failed` y solo confirman la página de regreso (con el `id`) y el aviso. Se comprueba en el sandbox real (#242).
- Una consulta que choca con otra transacción ya registrada en otro intento falla con `TRANSACTION_REUSED` (ADR-052) y solo queda en el log.
- Con la imagen anterior, la página de regreso responde 404 y los pagos se confirman solo por el aviso.

## Alternativas descartadas

- Una ruta con sesión que la app llame al volver: la app no sabe cuándo termina el checkout en Android (ADR-034) y no recibe el `id` de la transacción.
- Consultar dentro del barrido que libera al operador: un Wompi lento retrasaría la liberación.
- Limitar las consultas en la memoria del proceso: no vale con varias réplicas.
