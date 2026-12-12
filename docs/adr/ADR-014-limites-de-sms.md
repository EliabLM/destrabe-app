# ADR-014: límites de envío del OTP en Postgres

**Fecha:** 16 de noviembre de 2026 (#12)
**Estado:** Aceptado
**Aplica a:** `backend/src/lib/smsGuard.ts`, `backend/src/lib/auth.ts` y las variables `SMS_*` de `backend/src/lib/env.ts`

## Contexto

El registro está abierto a cualquiera y cada código cuesta dinero. En algunas rutas un SMS de Plivo llega a USD 0,38.

## Decisión

Cada envío se registra en la tabla `SmsSendLog`, salvo los de los números de prueba, que no envían SMS ([ADR-017](./ADR-017-codigos-de-demo-y-pruebas.md)). Antes de enviar se cuentan los envíos recientes por número, por IP y en total. El tope diario es de 20 SMS, unos USD 7,6 en el peor caso.

- **Dos comprobaciones.** `checkSmsAllowed` corta antes de generar el código. `reserveSmsSend` vuelve a contar y registra el envío en una transacción con cerrojo (`pg_advisory_xact_lock`), para que dos peticiones a la vez no pasen el tope.
- **El envío cuenta aunque Plivo falle.** Se prefiere bloquear de más que gastar de más.
- **El teléfono y la IP se guardan como HMAC**, nunca en claro.
- **Si la transacción no termina a tiempo, se responde 503 y no se envía.**

## Consecuencias

- No se puede configurar `advanced.backgroundTasks` en Better Auth: dejaría de esperar a `sendOTP`, y los 429 y 503 de `reserveSmsSend` no llegarían al cliente aunque el código sí se generara. Los de `checkSmsAllowed` sí llegan, porque corta antes.
- `RETENTION_MS` debe ser mayor que la ventana más larga de los límites, que es de 24 horas. Hoy son 2 días. Si baja de ahí, se borran envíos que todavía cuentan y los topes dejan de cumplirse.
- Cambiar `BETTER_AUTH_SECRET` cambia los HMAC y reinicia los contadores por número y por IP. El tope diario se mantiene.
- Cuando no se conoce la IP, todos esos envíos comparten el contador `unknown`.
- La clave del cerrojo es propia de los envíos. Otro cerrojo debe usar otra (ver [ADR-024](./ADR-024-expiracion-por-barrido.md)).

## Alternativa descartada

Contar en memoria: un reinicio borraría los contadores.
