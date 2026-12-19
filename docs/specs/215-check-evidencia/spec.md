# Spec — 215: check de CI que exige evidencia en el PR

**Issue:** #215 · **Tipo:** chore · **Padre:** #212

## Qué cambia

Hoy nada obliga a que el cuerpo del PR traiga cómo se probó ni la evidencia. Se agrega el workflow `evidencia-pr.yml` (job `evidencia-pr`), que llama a la función pura `validarEvidenciaPr` de `scripts/validar-evidencia-pr.mjs`.

## REQ-EVI-001: tipo y secciones exigidas

El tipo sale del prefijo del título (Conventional Commits). Una sección es un encabezado Markdown (`#` a `######`) con contenido propio; llega hasta el siguiente encabezado del mismo nivel o superior. Los encabezados dentro de bloques de código y el texto de los comentarios HTML no cuentan.

- `feat`, `fix`, `hotfix`, `refactor`, `perf`: exigen «Cómo se probó», «Evidencia» y «RED → GREEN».
- `chore`, `docs`, `ci`, `test`, `build`, `style`, `revert`: exigen solo «Cómo se probó».
- Un título sin tipo reconocible se trata como el grupo estricto; el check del título ya falla aparte.

## REQ-EVI-002: contenido de «Evidencia»

Lleva al menos una imagen (`![…](…)` o `<img …>` fuera de bloques de código) o una línea que empiece por «Sin cambio visible:» seguida de un motivo.

## REQ-EVI-003: Dependabot

Si el autor es `dependabot[bot]`, pasa sin revisar el cuerpo.

## REQ-EVI-004: mensaje

El error lista lo que falta, sección por sección, y dice cómo arreglarlo: editar el cuerpo del PR basta, el check se vuelve a correr.

## REQ-EVI-005: workflow

Corre en `pull_request` (`opened`, `edited`, `synchronize`, `reopened`), con `permissions: contents: read`. Título, cuerpo y autor llegan por variables de entorno, nunca interpolados dentro de `run`. No usa secretos ni `pull_request_target`.

```gherkin
Escenario: feat sin evidencia
  Dado un PR "feat: x" con solo «Cómo se probó»
  Entonces falla y lista «Evidencia» y «RED → GREEN»
Escenario: fix sin cambio visible
  Dado un PR "fix: x" con las tres secciones y "Sin cambio visible: solo API"
  Entonces pasa
Escenario: chore con una sola sección
  Dado un PR "chore: x" con «Cómo se probó»
  Entonces pasa
Escenario: Dependabot
  Dado un PR de dependabot[bot] con el cuerpo vacío
  Entonces pasa
```

## Fuera de este PR

Hacer el check obligatorio en la protección de `main` requiere permisos de administración del repo: se hace tras fusionar (comando en el PR).
