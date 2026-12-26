# ADR-056: un proceso de fondo avisa por correo de cada caso de devolución

**Fecha:** 25 de diciembre de 2026 (#248)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/refundCaseNotice.ts`, `backend/src/jobs/refundCaseNotice.job.ts`, `backend/src/lib/resend.ts`, la tabla `RefundCaseNotice` y las variables `RESEND_API_KEY`, `REFUND_NOTICE_FROM` y `REFUND_NOTICE_TO`

## Contexto

La devolución se hace a mano (ADR-055) y al cliente se le promete en 3 días hábiles. El administrador debe enterarse de cada caso nuevo sin que un fallo del correo afecte la cancelación.

## Decisión

- **El caso guardado es la cola.** `startServer` arranca un proceso que, al iniciar y cada 30 segundos, toma hasta 20 casos `PENDING` sin aviso, del más antiguo al más nuevo. Quien crea un caso no llama al correo, así que la cancelación no lo espera y los casos creados por otra vía también se avisan.
- **El correo lleva solo el número del caso** (`RefundCase.id`), en el asunto y en el texto. Los demás datos se consultan en la app con permisos de administrador.
- **Los intentos van en `RefundCaseNotice`, no en `RefundCase`**, porque `POST /services/:id/cancel` devuelve el caso completo.
- **El intento se guarda antes de enviar.** La escritura exige que nadie más haya tomado el caso, así que de dos pasadas simultáneas envía una. Si el proceso muere durante el envío, el intento queda contado y se repite a su hora.
- **Hasta 6 intentos**, con esperas de 1, 5, 30, 120 y 720 minutos. El conteo y la hora del siguiente están en la base, así que sobreviven a un reinicio. Al agotarlos queda `refund_case_notice_gave_up` en el log y no se intenta más.
- **Cada petición lleva `Idempotency-Key: refund-case/<id>`.** Resend no repite un correo con la misma clave durante 24 horas; por eso las esperas suman menos.
- **Sin `RESEND_API_KEY`, el log es el canal:** queda una línea `refund_case_notice` con el número y el caso cuenta como avisado. Con llave, el remitente y el destinatario son obligatorios para arrancar.
- **`sendEmail` usa `fetch`, sin el SDK de Resend**, con un límite de 10 segundos, como Plivo (ADR-030). El error dice el estado HTTP o que no hubo respuesta; no copia el cuerpo, la llave ni el destinatario.

## Consecuencias

- El correo puede tardar hasta unos 30 segundos después de la cancelación.
- Un caso cerrado antes del envío no se avisa.
- Al desplegar se avisan también los casos pendientes que ya existían.
- Configurar la llave después no envía los casos que ya quedaron en el log.
- Puede llegar un correo repetido si Resend lo aceptó, el backend no pudo guardar el envío y el siguiente intento ocurre pasadas 24 horas, por ejemplo tras una caída larga.
- Reintentar un caso agotado exige poner `attempts` en 0 (`docs/runbooks/operacion-backend.md`).

## Alternativas descartadas

- Enviar dentro de la petición que cancela, o justo después: la persona esperaría a Resend, o un reinicio perdería el aviso.
- Una cola con Redis: el ADR-024 la quitó y aquí basta Postgres.
