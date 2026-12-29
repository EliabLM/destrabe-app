# ADR-066: `css-select` se fuerza a la 7 por encima de lo que pide `react-native-svg`

**Fecha:** 29 de diciembre de 2026 (#316)
**Estado:** Aceptado
**Aplica a:** `overrides` del `package.json` raíz y las actualizaciones de `react-native-svg`

## Contexto

`react-native-svg` 15.16.0 pide `css-select` ^5.1.0, que trae `domutils` 3 y `css-what` 6. `domutils` hasta 4.0.2 tiene [GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf) (y otros cinco) y `css-what` hasta 8.0.0 tiene tres avisos, y npm no ofrece arreglo automático. Forzar solo `domutils` no sirve: `css-select` 5 falla con `domutils` 4 (mismo caso que pos-system#955).

## Decisión

- El `package.json` raíz tiene un `overrides` de `css-select` a `7.0.0` exacto. Esa versión pide `domutils` ^4.0.2 y `css-what` ^8.0.0, y el lock queda con `domutils` 4.1.2 y `css-what` 8.1.0.
- `dependencias.avisos.test.ts` comprueba que toda copia de `domutils` sea 4.1.0 o posterior y toda de `css-what`, 8.1.0 o posterior.
- Para regenerar el lock con el override, `npm update css-select css-what domutils nth-check boolbase`: `npm install` no vuelve a resolver una entrada que ya está en el lock.

## Consecuencias

- `react-native-svg` corre con una `css-select` más nueva que la que declara. Al actualizar `react-native-svg` o `lucide-react-native`, revise que los SVG sigan dibujándose.
- Se quita cuando `react-native-svg` pida `css-select` 7 o posterior. Se comprueba con `npm view react-native-svg@<versión> dependencies.css-select`. La prueba del lock se conserva.
