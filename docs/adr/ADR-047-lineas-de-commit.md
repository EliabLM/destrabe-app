# ADR-047: el largo de las líneas de commit se revisa en el check del título

**Fecha:** 20 de diciembre de 2026 (#221)
**Estado:** Aceptado
**Aplica a:** `.github/workflows/titulo-pr.yml` y `scripts/validar-lineas-commit.mjs`

## Contexto

En la revisión de PR hubo que pedir varias veces que se acortaran líneas de commit, y el check del título no miraba los commits. La regla es la misma de POS Ágil (pos-system#654).

## Decisión

- La revisión es un segundo paso del job del título, para no cambiar el nombre del check.
- Los commits se leen de la API del PR, con `pull-requests: read`, y pasan al script por la entrada estándar: un mensaje de commit es texto que controla quien abre el PR.
- El script escapa `%` y el retorno de carro antes de escribir la anotación, para que un mensaje no abra otra orden del runner.
- Un carácter es un grafema: una tilde descompuesta o un emoji compuesto cuentan uno.
- Los merges se reconocen por sus padres y Dependabot por el autor `dependabot[bot]`.

## Consecuencias

- GitHub deduce el autor del correo del commit, así que un commit puede hacerse pasar por Dependabot. Es un control de forma; la revisión del PR sigue siendo el control real.
- La API entrega como máximo 250 commits por PR: los que pasen de ahí quedan sin revisar.
