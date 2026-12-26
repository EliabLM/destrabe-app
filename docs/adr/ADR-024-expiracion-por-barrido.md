# ADR-024: los servicios vencen con un barrido en Postgres

**Fecha:** 18 de noviembre de 2026 (#14, #26); ampliado el 26 de diciembre de 2026 (#233)
**Estado:** Aceptado
**Aplica a:** `backend/src/jobs/serviceExpiry.job.ts`, `backend/src/bootstrap.ts` y `SERVICE_EXPIRY_SWEEP_SECONDS`

## Contexto

La expiración usaba Redis y BullMQ con un trabajo por servicio. Era un contenedor más en un servidor pequeño, y la salud de toda la API dependía de él.

## Decisión

El proceso de la API ejecuta un `UPDATE` periódico que cancela los servicios `PENDING` y `QUOTED` con `expiresAt` vencido. Al crear un servicio no se programa nada.

- La misma `expiresAt` vale para los dos estados: un servicio con cotizaciones también se cancela si el cliente no acepta ninguna a tiempo.
- `pg_try_advisory_xact_lock` deja que barra una sola réplica a la vez.
- El cliente se notifica después de guardar el cambio, para no avisar de algo que se revirtió.
- Desde #233, cada pasada primero libera los servicios por confirmar con la hora límite vencida (ADR-050) y después vence las solicitudes. Así una solicitud recién liberada no se cancela con su `expiresAt` anterior.
- Desde #246, cada pasada termina abriendo los casos de devolución que falten (ADR-057).

## Consecuencias

- Entre el vencimiento y el siguiente barrido, el servicio sigue `PENDING` o `QUOTED`. Quien ofrezca, cotice o acepte un servicio abierto debe revisar también `expiresAt`. Cancelarlo no lo necesita, y las listas propias del cliente muestran el estado guardado.
- Cada cerrojo necesita una clave distinta: 707001 es la del barrido y 4205005 la de los envíos de SMS.
- Si llegan notificaciones push o colas con reintentos, Redis puede volver a hacer falta.

## Alternativa descartada

Seguir con Redis y BullMQ, por el contenedor extra y la dependencia de salud.
