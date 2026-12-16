# Spec — 210: subir `semver` a una versión sin el aviso GHSA-rfgr-cjwv-66j6

**Issue:** #210 · **Tipo:** chore

## Qué cambia

`npm audit --omit=dev` marca `semver` 7.8.5 (moderado), la copia de `node_modules/semver`. La corrección está en 7.8.6, que cabe en los rangos de la serie 7 que ya piden sus dependientes. En `package-lock.json` cambia solo esa entrada; ningún `package.json` ni código de producción cambia.

## REQ-210-001: versión corregida

```gherkin
Escenario: semver en el lock
  Dado el package-lock.json del repo
  Entonces node_modules/semver es de la serie 7
  Y toda copia de semver de la serie 7 es 7.8.6 o posterior
```

## Fuera de alcance

Las copias de `semver` 6.3.2 y los avisos moderados de `minimatch` y `css-what`.
