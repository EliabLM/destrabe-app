# Spec — 156: lint sin comentarios y base que solo baja

**Issue:** #156 (hijo de #155) · **Tipo:** chore

## Qué cambia

- Una regla propia de ESLint, `destrabe/sin-comentarios`, rechaza en nivel `error` todo comentario de TypeScript o JavaScript que no sea una directiva permitida. El mensaje dice qué hacer: decisión a un ADR, algo a medias a un issue, lo demás se borra.
- Los comentarios que ya existen quedan en `eslint-suppressions.json` (supresiones nativas de ESLint), en la raíz. Es una sola base para `app`, `backend`, `shared` y `scripts`.
- Un control aparte (`npm run lint:comentarios`) corre en el job "Checks rápidos". Cuenta los comentarios sin obedecer los `eslint-disable` ni `eslint.config.mjs` y compara el total con el de `main`.

No se borra ningún comentario ni cambia el comportamiento de la app.

## REQ-LC-001: directivas permitidas

`eslint-disable`, `eslint-disable-line`, `eslint-disable-next-line` y `eslint-enable` con el nombre de la regla, `@ts-expect-error`, `/// <reference ... />`, `@type` en archivos JavaScript, `#__PURE__` y la primera línea `#!`.

```gherkin
Escenario: comentario nuevo
  Dado un archivo con un comentario de línea, de bloque, JSDoc o de JSX
  Entonces el lint falla y explica qué hacer
Escenario: texto que parece comentario
  Dada una cadena, una plantilla, una expresión regular o una URL con "//"
  Entonces el lint pasa
Escenario: directiva permitida
  Dada una directiva de la lista
  Entonces el lint pasa
```

## REQ-LC-002: base que solo baja

```gherkin
Escenario: base creada
  Dada la base con los comentarios de hoy
  Entonces el lint pasa sin borrar nada
Escenario: comentario de más o archivo nuevo con comentarios
  Entonces el lint falla
Escenario: se borra un comentario sin actualizar la base
  Entonces el lint falla
  Y pasa después de "npm run lint:bajar-base"
Escenario: lint desde la app
  Cuando se lanza "npm run lint" en la raíz o en app
  Entonces los archivos de app dan el mismo resultado
```

## REQ-LC-003: control en el CI

En un PR se compara con `main`; en el push a `main`, con el commit anterior de `main`.

```gherkin
Escenario: la base sube
  Dado un total mayor que el de la referencia
  Entonces el control falla
Escenario: directiva que apaga la regla
  Dado un "eslint-disable" sin nombre de regla, o uno que nombra "destrabe/sin-comentarios"
  Entonces el control falla, aunque el comentario esté en la base
Escenario: la regla se apaga en la configuración
  Dados comentarios que no están en la base
  Entonces el control falla
Escenario: base ausente o referencia que no existe
  Entonces el control falla
Escenario: la referencia todavía no tiene base
  Entonces no se compara el total (solo pasa en el PR que la crea)
```

## Fuera de alcance

- Borrar comentarios, crear ADR e issues de excusas (#157 en adelante).
- El código generado (`dist`, `.expo`, `coverage`, `node_modules`, `generated`).
- Comentarios de SQL, Prisma, YAML, CSS, Dockerfile y shell.
