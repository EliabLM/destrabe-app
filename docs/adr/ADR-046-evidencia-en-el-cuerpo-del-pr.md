# ADR-046: la evidencia del PR se exige por el título y el cuerpo, sin tocar el código

**Fecha:** 19 de diciembre de 2026 (#215)
**Estado:** Aceptado
**Aplica a:** `.github/workflows/evidencia-pr.yml` y `scripts/validar-evidencia-pr.mjs`

## Contexto

Un PR con las pruebas en verde no dice si el dev vio su cambio funcionando. El check revisa el texto del PR, que escribe cualquiera que abra uno, y corre en cada edición.

## Decisión

- La regla es una función pura (`validarEvidenciaPr`); el workflow solo le pasa el título, el cuerpo y el autor.
- Título, cuerpo y autor entran al script por variables de entorno, nunca dentro de `run`: el texto del PR es entrada no confiable.
- El workflow usa el evento `pull_request` con permisos de solo lectura, sin secretos. No usa `pull_request_target`, que daría permisos y secretos a un texto que controla quien abre el PR.
- El script se baja con un checkout parcial del código de la propia rama del PR; es lectura y el job no tiene escritura ni secretos, así que un PR que lo cambie solo puede cambiar su propio resultado, y el control real es la revisión del Cto.
- Un título sin tipo reconocible se trata como `feat`: es el caso que más pide, y el check del título ya lo marca aparte.
- `style` y `revert` quedan con `chore`, `docs`, `ci`, `test` y `build`: solo «Cómo se probó».
- Dependabot se exime por el autor `dependabot[bot]`, no por el título ni la rama, que cualquiera puede imitar.

## Consecuencias

- El check solo comprueba que las secciones existan y tengan contenido; no juzga si la evidencia es buena.
- El nombre del check obligatorio de `main` es `evidencia-pr` (el del job).
- Un cambio en el formato de las secciones se hace en el script y su prueba, no en el workflow.
