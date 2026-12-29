# Spec — 315: forzar `mysql2` 3.25.0 sin el aviso GHSA-f763-mv98-7rv9

**Issue:** #315 · **Tipo:** chore

## Qué cambia

`npm audit --omit=dev` marca `mysql2` 3.24.4 (inyección SQL con el modo `NO_BACKSLASH_ESCAPES`). Llega por `prisma` 7.10.1, que lo pide con versión exacta. La corrección está en 3.25.0; `npm audit fix --force` solo ofrece Prisma 8, un salto mayor. Un `overrides` exacto en el `package.json` raíz sube `mysql2` a 3.25.0. En `package-lock.json` cambia solo la entrada de `mysql2`; el código no cambia.

## REQ-315-001: versión corregida

```gherkin
Escenario: mysql2 en el lock
  Dado el package-lock.json del repo
  Entonces toda copia de mysql2 es 3.25.0 o posterior
  Y toda copia de mysql2 es de la serie 3
```

## REQ-315-002: el aviso desaparece

`npm audit --omit=dev` ya no muestra GHSA-f763-mv98-7rv9.

## REQ-315-003: Prisma sigue funcionando

Prisma sigue en 7.10.1. `prisma generate`, `prisma migrate deploy` y el arranque de la API se comprueban con los jobs de `ci.yml`.

## REQ-315-004: cuándo se quita

La condición para retirar el `overrides` queda escrita en un ADR.

## Fuera de alcance

Los demás avisos de `npm audit` (`node-forge` y los moderados).
