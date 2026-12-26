# Design — 248: avisar por correo de cada devolución nueva

**Spec:** `docs/specs/248-correo-devolucion-nueva/spec.md`.

## D1 — Esquema

Tabla `RefundCaseNotice`: `refundCaseId` (clave primaria, `Restrict` a `RefundCase`), `attempts`, `nextAttemptAt`, `sentAt?` y `createdAt`. Va aparte de `RefundCase` porque la cancelación devuelve el caso completo a la app y estos datos son internos. Quien crea un caso no crea esta fila.

## D2 — `lib/resend.ts`

`sendEmail({ to, from, subject, text, idempotencyKey }, signal)` hace `POST https://api.resend.com/emails` con `fetch` y 10 s de tope. Un error dice solo el estado HTTP o que no hubo respuesta.

## D3 — `services/refundCaseNotice.ts`

`sendRefundCaseNotices({ clock, signal })`, una pasada:

1. Lee hasta 20 casos `PENDING` sin fila de aviso, o con `sentAt` nulo, `nextAttemptAt` vencido y menos de 6 intentos, del más antiguo al más nuevo.
2. Toma cada caso escribiendo el intento y la hora del siguiente: la primera vez crea la fila (la clave primaria deja pasar a una sola pasada) y después la actualiza solo si el conteo no cambió. Si no escribe nada, otra pasada lo tomó.
3. Envía. Si sale bien, fija `sentAt`. Si falla, deja `refund_case_notice_failed` en el log; en el último intento, `refund_case_notice_gave_up`.

El intento se cuenta antes de enviar: si el proceso muere a mitad, el caso se reintenta y la clave de idempotencia evita el segundo correo. Las esperas suman menos de 24 horas para no salir de esa ventana.

## D4 — Proceso de fondo

`jobs/refundCaseNotice.job.ts` usa `startPeriodicJob` cada 30 s. `startServer` lo arranca y `server.ts` lo registra en `steps`.

## Pruebas

- Base de datos (`refundCaseNotice.lifecycle.test.ts`): cancelar por la API y correr la pasada, con `fetch` simulado.
- Unitarias: `resend.test.ts`, `env.test.ts` y `bootstrap.test.ts`.
