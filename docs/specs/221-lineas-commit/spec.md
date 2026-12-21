# Spec — 221: CI revisa las líneas de los commits del PR

**Issue:** #221 · **Tipo:** chore (ci)

## Qué cambia

El check «Título con Conventional Commits» solo mira el título del PR. El mismo job (`titulo-pr.yml`, sin cambiar su nombre) pasa a revisar además el largo de cada línea de cada commit del PR, con la función pura de `scripts/validar-lineas-commit.mjs`.

## REQ-LC-001: largo

Ninguna línea del mensaje de un commit, asunto o cuerpo, pasa de 72 caracteres. Una letra con tilde o un emoji cuentan como uno. El salto de línea y los espacios finales no cuentan.

## REQ-LC-002: excepciones

- Las líneas que empiezan por `Co-Authored-By:`.
- Un enlace solo en su línea (puede ir sangrado o entre `<>`). Con texto o una viñeta en la misma línea, cuenta.
- Los commits de merge (dos o más padres) y los de `dependabot[bot]`.

## REQ-LC-003: error

Dice el commit, el número de línea (la 1 es el asunto), su largo y el texto, y cómo arreglarlo: `git commit --amend` o `git rebase -i origin/main`, y `git push --force-with-lease`.

## REQ-LC-004: workflow

Evento `pull_request`, permisos `contents: read` y `pull-requests: read`, acciones fijadas por SHA, y los datos del PR entran por variables de entorno o por la entrada estándar, nunca interpolados dentro de `run`. La API de GitHub entrega como máximo 250 commits por PR.

```gherkin
Escenario: línea de 72
  Dado un commit con asunto y cuerpo de 72 caracteres
  Entonces pasa
Escenario: línea de 73
  Dado un commit con una línea del cuerpo de 73 caracteres
  Entonces falla y nombra el commit y la línea
Escenario: excepciones
  Dado un Co-Authored-By largo, un enlace largo solo en su línea,
       un merge o un commit de Dependabot
  Entonces pasa
```
