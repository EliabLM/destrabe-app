# Spec: actualizar axios en la app

**Issue:** #281 · **Tipo:** chore

## Qué cambia

`npm audit` marca axios 1.21.1 con un aviso moderado ([GHSA-26pv-57r2-4g6r](https://github.com/advisories/GHSA-26pv-57r2-4g6r)): con una `baseURL` de solo barras, `allowAbsoluteUrls` no impide que la petición salga a otro servidor. La primera versión corregida es la 1.22.0.

`app/package.json` pide `^1.22.0` y `package-lock.json` pasa a esa versión. También sale del lock `proxy-from-env`, que axios ya no usa. El código no cambia.

La app usa axios en `app/src/lib/api.ts`, con una dirección completa como `baseURL` y sin `allowAbsoluteUrls`.

## Escenarios

```gherkin
Escenario: aviso corregido
  Dado el package-lock.json del repo
  Cuando se ejecuta npm audit
  Entonces axios no aparece entre los avisos

Escenario: una sola copia en la raíz
  Dado el package-lock.json del repo
  Entonces axios está solo en node_modules/axios
  Y las pruebas del backend que lo importan lo encuentran

Escenario: la app sigue igual
  Cuando se ejecutan las pruebas de la app, ts:check y expo-doctor
  Entonces pasan sin cambiar el código
```

## Fuera de alcance

- Los demás avisos de `npm audit`.
- Declarar axios en `backend`: hoy solo lo importan dos pruebas y lo toman de la raíz.
