# ADR-020: los secretos se comparan en tiempo constante

**Fecha:** 24 de noviembre de 2026 (#16)
**Estado:** Aceptado
**Aplica a:** `backend/src/lib/secrets.ts`, `backend/src/services/paymentGateway.ts`, `backend/src/services/wompiGateway.ts` y todo secreto de una petición que compare el código del backend

## Contexto

El webhook de pagos es público. Hoy la única pasarela es el stub y se protege con un token. Comparar con `===` termina antes cuanto antes difieren los textos, y ese tiempo ayuda a adivinar el token.

## Decisión

Para el token del stub, se calcula el SHA-256 de los dos valores y se comparan con `timingSafeEqual`. Otro secreto que compare el código del backend sigue la misma regla. El código OTP lo compara Better Auth, y los tokens de sesión e invitación se buscan en la base.

## Consecuencias

- Los resúmenes miden siempre lo mismo. Sin ellos, `timingSafeEqual` lanza un error con largos distintos, y comparar antes el largo revelaría el del token.
- Un token ausente responde 401, igual que uno incorrecto.
