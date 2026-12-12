# ADR-018: los datos sensibles no salen al log

**Fecha:** 18 de noviembre de 2026 (#24, #66)
**Estado:** Aceptado
**Aplica a:** `backend/src/lib/logger.ts`, `backend/src/lib/logMask.ts`, `backend/src/middleware/requestLogger.ts`, `backend/src/lib/plivo.ts` y todo módulo que registre eventos

## Contexto

Los logs quedan guardados en Coolify. Una credencial, un código o un teléfono que entre ahí ya no se controla.

## Decisión

- El logger oculta los campos con nombre sensible (`SENSITIVE_KEYS`), hasta dos niveles dentro del objeto.
- Los teléfonos se escriben con `maskPhone`, en el campo `phoneMasked`. Los números que aparezcan en el texto de un error también se enmascaran, porque Prisma repite los argumentos en sus mensajes.
- Por petición se registra la ruta sin la consulta, que puede traer datos personales. Tampoco van las cabeceras ni el cuerpo.
- Un `X-Request-Id` ajeno se acepta solo si es corto y con caracteres seguros. Si no, se genera otro.
- Los errores de Plivo no llevan el mensaje ni el destinatario. El cuerpo de su respuesta se descarta porque puede repetirlos.

## Consecuencias

- `code` no se oculta, porque también nombra códigos de error como `P2002`. Por eso un código OTP nunca se registra en ese campo.
- Los nombres con guion, `set-cookie` y `x-webhook-token`, se ocultan dentro de un objeto, pero no si van en el primer nivel del evento. Hasta que se corrija en #170, no los registre ahí.
- Un dato sensible a más de dos niveles no se oculta solo: quien lo registre debe quitarlo.
- La única excepción es el código de la demo y el de desarrollo ([ADR-017](./ADR-017-codigos-de-demo-y-pruebas.md)).
