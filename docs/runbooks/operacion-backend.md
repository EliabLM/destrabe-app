# Operación del backend (DCC-17)

## Sondas de salud

| Ruta                | Qué comprueba                                              | Uso                                         |
| ------------------- | ---------------------------------------------------------- | ------------------------------------------- |
| `GET /health/live`  | Solo que el proceso responde. No toca la BD.               | Healthcheck del contenedor en Coolify.      |
| `GET /health/ready` | BD (`SELECT 1`), con 2 s de tope.                          | Saber si la API puede atender; diagnóstico. |
| `GET /health`       | Igual que `/health/ready`. Se mantiene por compatibilidad. | —                                           |

Coolify debe usar `/health/live`: si la BD falla un momento, el contenedor no se reinicia en bucle; `/health/ready` responde 503 y lo deja ver. El cambio en Coolify lo hace `ops` con permiso del usuario.

Las sondas que responden bien no se registran en el log; si una falla (por ejemplo, `/health/ready` con 503), sí queda la línea.

## Logs

- Una línea JSON por evento en stdout (`pino`). Coolify ya guarda la salida del contenedor.
- El nivel se fija con `LOG_LEVEL` (`fatal|error|warn|info|debug|trace|silent`; por defecto `info`; un valor distinto hace fallar el arranque). Para ver más detalle basta cambiar la variable en Coolify y reiniciar; no hace falta una imagen nueva. Todos los módulos del backend escriben con este logger, sin `console.*`.
- Cada petición lleva un `requestId`: se toma de la cabecera `X-Request-Id` si llega una válida (hasta 128 caracteres `A-Z a-z 0-9 _ . : -`) y si no se genera. Se devuelve siempre en `X-Request-Id`.
- Por petición se registra método, ruta (sin query), estado y duración. No se registran cabeceras ni cuerpo.
- Se ocultan (`[REDACTED]`) los campos `authorization`, `cookie`, `set-cookie`, `x-webhook-token`, `password`, `token`, `accessToken`, `refreshToken`, `secret`, `otp`, `otpCode`, `phone` y `phoneNumber`. Los números de teléfono dentro del texto de un error se enmascaran (`+57******4567`).

## Cobros por devolver

Un cobro aprobado que no confirmó el servicio deja una línea `warn` con `event: "payment_refund_pending"` y abre un caso de devolución (ADR-057). Cada caso nuevo, también el de una cancelación (ADR-055), deja una línea `refund_case_opened`. El administrador los consulta en `GET /api/admin/refund-cases` y los marca como hechos en `POST /api/admin/refund-cases/<número del caso>/close` (ADR-060), que deja una línea `refund_case_closed`. No los cierre con SQL: el pago no quedaría como devuelto. Para listar los pendientes desde la base:

```sql
SELECT c.id, c.reason, c.amount, c.currency, c."createdAt", a.reference, a."transactionId"
FROM "RefundCase" c LEFT JOIN "PaymentAttempt" a ON a.id = c."attemptId"
WHERE c.status = 'PENDING' ORDER BY c."createdAt";
```

Una línea `payment_unknown_reference` es un aviso con una referencia que no existe, con su valor y moneda: no tiene fila y hay que buscar la transacción en la pasarela.

## Distancia de las solicitudes

Al crear una solicitud, el backend pide a Mapbox la distancia por carretera entre los puntos redondeados (ADR-063). Para eso, en Coolify: `MAPBOX_ACCESS_TOKEN`, un token de Mapbox que empiece por `pk.` o `sk.`; si tiene otra forma, el contenedor no arranca. Sin token, o si Mapbox falla o tarda más de 2,5 segundos, la solicitud se crea con la distancia en línea recta y la app la marca como aproximada. Cada respaldo deja una línea `Mapbox route unavailable` con el motivo (`timeout`, `network`, `http_status` con su `status`, `no_route` o `bad_response`), sin el token.

## Correo de devoluciones nuevas

Cada caso de devolución pendiente genera un correo con su número (ADR-056). Para enviarlo, en Coolify: `RESEND_API_KEY`, `REFUND_NOTICE_FROM` (de un dominio verificado en Resend) y `REFUND_NOTICE_TO`. Con la llave y sin alguna de las otras dos, el contenedor no arranca y el log nombra la variable. Sin la llave, cada caso deja una línea `refund_case_notice` y cuenta como avisado: configurarla después no envía los anteriores.

Una línea `refund_case_notice_failed` es un intento fallido, con el motivo; se reintenta solo. `refund_case_notice_gave_up` es un caso que agotó los 6 intentos. Corrija la causa y, para volver a intentarlo:

```sql
UPDATE "RefundCaseNotice" SET attempts = 0, "nextAttemptAt" = NOW()
WHERE "refundCaseId" = '<número del caso>' AND "sentAt" IS NULL;
```

## Pasarela de pago

`PAYMENT_GATEWAY` elige la pasarela: `stub` (por defecto, pago simulado) o `wompi` (ADR-052). Para usar Wompi, en Coolify:

1. `PAYMENT_GATEWAY=wompi`.
2. `WOMPI_PUBLIC_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET` y `WOMPI_PRIVATE_KEY`, las cuatro del mismo ambiente (sandbox: `pub_test_`, `test_integrity_`, `test_events_`, `prv_test_`). Si falta una o se mezclan ambientes, el contenedor no arranca y el log nombra la variable.
3. En el panel de Wompi, la URL de eventos `https://<dominio de la API>/payments/webhook`. Sandbox y producción tienen URL de eventos aparte.
4. `BETTER_AUTH_URL` con el dominio público de la API: el checkout vuelve a `<BETTER_AUTH_URL>/payments/return/<referencia>` (ADR-053). No se configura en el panel de Wompi.

Para volver al simulado: `PAYMENT_GATEWAY=stub` y `PAYMENT_WEBHOOK_TOKEN` definido. Un aviso con firma inválida responde 401; uno con una transacción que ya está en otro intento, 409 y una línea `payment_transaction_reused`.

Al arrancar, la línea `payment_gateway` dice la pasarela y, con Wompi, `wompiEnvironment` (`sandbox` o `production`), según el prefijo de las llaves. Con Wompi, el backend también consulta el pago al volver del checkout y cada 15 segundos para los intentos abiertos y los que vencieron hace menos de 30 minutos (ADR-053). Una línea `payment_check_failed` es una consulta que falló, con la referencia y el motivo: el operador se libera igual a la hora límite y el aviso sigue confirmando. Si aparece en cada pasada del proceso de fondo, revise la llave privada o la búsqueda por referencia. Una línea `payment_voided_after_approval` es un rechazo o anulación de una transacción que ya había cobrado un intento: el servicio no cambió y hay que revisarla en el panel de Wompi.

## Fotos

Las fotos de las solicitudes van en un bucket privado de OCI compatible con S3 (ADR-064). En Coolify, las cinco variables o ninguna:

- `S3_ENDPOINT`: `https://<namespace>.compat.objectstorage.<región>.oraclecloud.com`.
- `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` y `S3_SECRET_ACCESS_KEY` (llave secreta de cliente de OCI).

Con algunas, el contenedor no arranca y el log nombra las que faltan. Sin ninguna, `GET /api/photos` responde `available: false`, subir responde 503 `PHOTOS_UNAVAILABLE` y las fotos no se muestran; lo demás funciona. `PHOTO_UPLOADS_PER_HOUR` (20 por defecto) limita las subidas de cada usuario.

Si el bucket no responde, subir y ver una foto responden 503 `PHOTO_STORAGE_UNAVAILABLE`, a más tardar a los 20 s. Una línea `photo object left in bucket` es un archivo que no se pudo borrar: no se muestra y lo limpia el proceso de fotos.

Cada 15 minutos, el proceso de fotos borra las de servicios terminados o cancelados hace 90 días, las de cuentas eliminadas y los archivos sin registro con más de una hora (ADR-064). Lo que falla queda en la tabla `PhotoDeletion` y se reintenta en la siguiente pasada. En el log:

- `photo_deletion_retry`: el bucket no respondió; las claves esperan. Si se repite, revise el bucket o la llave.
- `photo_orphan_guard` (error): había demasiados archivos sin registro y no se borró ninguno. Revise que `DATABASE_URL` y las `S3_*` sean del mismo entorno; cada entorno tiene su bucket. Si de verdad sobran, bórrelos a mano.
- `photo_orphan_scan_failed`: no se pudo listar `service-photos/`. La llave necesita permiso para listar (`OBJECT_INSPECT`); sin él lo demás sigue.
- `photo_cleanup_failed`: falló la pasada completa, por ejemplo la base.

## Errores

- 4xx: igual que antes, `{ error, code }`.
- 5xx: `{ error: "Internal Server Error", code, requestId }`. El mensaje y la traza solo van al log; con el `requestId` se encuentra la línea. Los errores de dominio 5xx (p. ej. `PAYMENT_GATEWAY_ERROR`) conservan su `code`.

## Cabeceras HTTP

`helmet()` con su configuración por defecto y sin `X-Powered-By`. `CORS_ORIGIN` es obligatorio en producción y no puede ser `*`; en desarrollo local y pruebas vale `*` por defecto.

## Imagen

El workflow `Imagen` (`.github/workflows/build-push.yml`) publica al fusionar en `main` la imagen `linux/arm64` `ghcr.io/eliablm/destrabe-app` con los tags `<sha>` y `latest`. Coolify la descarga; el despliegue lo lanzan Ops o Eliab.

## Arranque y apagado

- La imagen arranca con `backend/docker-entrypoint.sh`: aplica las migraciones y, si terminan bien, hace `exec node`. Node queda como PID 1 y recibe las señales.
- Con `SIGTERM` o `SIGINT` el proceso deja de aceptar conexiones, espera las peticiones en curso, cierra los procesos de fondo registrados en `steps` (`backend/src/server.ts`), desconecta Prisma y sale con 0. Si algo falla sale con 1; si tarda más de 8 s, fuerza la salida con 1 (Docker manda `SIGKILL` a los 10 s).
- Hoy `steps` tiene el barrido de expiración de servicios (DCC-07), la limpieza de `Verification` y `Session` caducadas (#25, cada hora), la consulta de pagos en Wompi (ADR-053) y los avisos de devoluciones (ADR-056): todos se detienen antes de cerrar la BD. Un proceso de fondo nuevo se añade ahí.
- La imagen declara `HEALTHCHECK` contra `/health/live` con `node` (la base slim no trae `curl` ni `wget`). El job "Imagen Docker" del CI arranca la imagen con Postgres y comprueba `/health/live`, `/health/ready`, PID 1 `node`, estado `healthy` y que `docker stop` sale con 0 en menos de 10 s con `shutdown complete` en el log.
