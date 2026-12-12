# ADR-015: la IP del cliente sale solo de proxies de confianza

**Fecha:** 16 de noviembre de 2026 (#12)
**Estado:** Aceptado
**Aplica a:** `backend/src/app.ts`, `backend/src/middleware/clientIp.ts`, `backend/src/lib/auth.ts` y la variable `TRUST_PROXY`

## Contexto

Los límites de SMS cuentan por IP. Cualquiera puede escribir la cabecera `X-Forwarded-For`, así que confiar en ella permite saltarse el límite.

## Decisión

Express calcula la IP con `trust proxy`, y solo confía en las redes de `TRUST_PROXY`. Por defecto son loopback y las redes privadas, donde está Traefik. `normalizeClientIp` reemplaza `X-Forwarded-For` por esa única IP antes de llegar a Better Auth.

`TRUST_PROXY=true` está prohibido: confiaría en cualquier origen.

## Consecuencias

- Los límites y la sesión usan la misma IP, y Better Auth no necesita `trustedProxies`.
- `normalizeClientIp` debe ir antes de `authHandler`.
- El puerto del contenedor no se publica. Si se publicara, habría que limitar `TRUST_PROXY` a la red de Coolify.
