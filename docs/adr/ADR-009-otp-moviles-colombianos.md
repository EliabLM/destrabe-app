# ADR-009: OTP por SMS solo a móviles colombianos

**Fecha:** 16 de noviembre de 2026 (#12)
**Estado:** Aceptado
**Aplica a:** `shared/src/schemas/auth.schema.ts`, `backend/src/lib/auth.ts`, `backend/src/lib/smsGuard.ts` y el ingreso en la app

## Contexto

El registro está abierto a cualquiera y cada código cuesta un SMS. Plivo cobra mucho más en otras rutas.

## Decisión

El OTP solo se envía a móviles colombianos en formato E.164: `+57`, un `3` y 9 dígitos. La regla está en `@destrabe/shared` (`isColombianMobile` y `COLOMBIAN_MOBILE_REGEX`), y la usan la app, Better Auth (`phoneNumberValidator`), el control de envíos y las invitaciones. `env.ts` repite la expresión para validar `OTP_TEST_NUMBERS` y `OTP_LOG_NUMBERS`. Un número que no cumple se rechaza antes de llamar a Plivo.

## Consecuencias

- Quien tenga un número de otro país no puede registrarse.
- Para abrir otro país se cambia la regla compartida, se cambia `env.ts` y se revisan los topes de envío.
