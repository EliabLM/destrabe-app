# ADR-020: los secretos se comparan en tiempo constante

**Fecha:** 24 de noviembre de 2026 (#16)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/paymentGateway.ts` y toda comparación de un secreto que llegue en una petición

## Contexto

El webhook de pagos es público y se protege con un token. Comparar con `===` termina antes cuanto antes difieren los textos, y ese tiempo ayuda a adivinar el token.

## Decisión

Se calcula el SHA-256 de los dos valores y se comparan con `timingSafeEqual`.

## Consecuencias

- Los resúmenes miden siempre lo mismo. Sin ellos, `timingSafeEqual` lanza un error con largos distintos, y comparar antes el largo revelaría el del token.
- Un token ausente responde 401, igual que uno incorrecto.
