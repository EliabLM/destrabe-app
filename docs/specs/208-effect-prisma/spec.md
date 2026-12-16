# Spec — 208: forzar una versión de `effect` sin el aviso GHSA-7589-6fvf-x4pw

**Issue:** #208 · **Tipo:** chore

## Qué cambia

`npm audit --omit=dev` marca `effect` 3.20.0, que llega por `prisma` 7.10.1 → `@prisma/config` 7.10.1. `@prisma/config` pide esa versión exacta y la corrección está en 3.22.1. Un `overrides` en el `package.json` raíz la sube dentro de la serie 3. En `package-lock.json` cambia solo la entrada de `effect`; el código no cambia.

## REQ-208-001: versión corregida

```gherkin
Escenario: effect en el lock
  Dado el package-lock.json del repo
  Entonces toda copia de effect es 3.22.1 o posterior
  Y toda copia de effect es de la serie 3
```

## REQ-208-002: Prisma sigue funcionando

Prisma sigue en 7.10.1. `prisma generate`, `prisma migrate deploy`, la imagen de Docker y el arranque de la API se comprueban con los jobs que ya tiene `ci.yml`.

## REQ-208-003: cuándo se quita

La condición para retirar el `overrides` queda escrita en un ADR.

## Fuera de alcance

Los avisos moderados de `minimatch`, `css-what` y `semver`.
