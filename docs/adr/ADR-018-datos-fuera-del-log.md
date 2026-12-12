# ADR-018: los datos sensibles no salen al log

**Fecha:** 18 de noviembre de 2026 (#24, #66, #170)
**Estado:** Aceptado
**Aplica a:** `backend/src/lib/logger.ts`, `backend/src/lib/logMask.ts`, `backend/src/middleware/requestLogger.ts`, `backend/src/lib/plivo.ts` y todo módulo que registre eventos

## Contexto

Los logs quedan guardados en Coolify. Una credencial, un código o un teléfono que entre ahí ya no se controla.

## Decisión

- El logger oculta los campos cuyo nombre está en `SENSITIVE_KEYS`, en el primer nivel del evento y hasta dos niveles dentro de él. El nombre se compara tal cual, con sus mayúsculas.
- Los teléfonos se escriben con `maskPhone`, en el campo `phoneMasked`.
- En lo que se registra como `err` o `error`, cada texto, a cualquier profundidad, pasa por dos filtros: las secuencias de 10 a 15 dígitos seguidos se enmascaran como teléfonos y las cadenas de 64 caracteres hexadecimales salen como `[REDACTED]`. Un error puede repetir los datos de la llamada en el mensaje, la causa o propiedades como `meta` de Prisma, y el token de una invitación tiene esa forma.
- Por petición se registra la ruta sin la consulta, que puede traer datos personales. Tampoco van las cabeceras ni el cuerpo.
- Un `X-Request-Id` ajeno se acepta solo si es corto y con caracteres seguros. Si no, se genera otro.
- Los errores de Plivo no llevan el mensaje ni el destinatario. El cuerpo de su respuesta se descarta porque puede repetirlos.

## Consecuencias

- `code` no se oculta, porque también nombra códigos de error como `P2002`. Por eso un código OTP nunca se registra en ese campo.
- Fuera de `err` y `error`, un dato sensible a más de dos niveles o con otro nombre no se oculta solo: quien lo registre debe quitarlo.
- Los filtros de texto no miran `msg`, las claves de los objetos ni los valores numéricos. Registre siempre el error con un mensaje fijo: sin él, pino copia en `msg` el mensaje del error tal cual.
- En un error, el resumen SHA-256 de un token y cualquier otra cadena de 64 hexadecimales también se pierden para quien investiga.
- La única excepción es el código de la demo y el de desarrollo ([ADR-017](./ADR-017-codigos-de-demo-y-pruebas.md)).
