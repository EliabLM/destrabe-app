# Spec: `domutils` sin el aviso GHSA-42h4-gpjh-8xhf (#316)

## Qué cambia

- `npm audit --omit=dev` marca `domutils` <=4.0.2 (alto, GHSA-42h4-gpjh-8xhf y otros cinco) y `css-what` <=8.0.0 (moderado). Llegan por `react-native-svg > css-select@5`, que pide `domutils` ^3 y `css-what` ^6.
- npm no ofrece arreglo automático: `css-select` 5 no admite `domutils` 4 (falla; ver pos-system#955).
- El `package.json` raíz fuerza `css-select` a `7.0.0` exacto, que pide `domutils` ^4.0.2 y `css-what` ^8.0.0. Con eso el lock toma `domutils` 4.1.2 y `css-what` 8.1.0, ambos corregidos.
- Se anota en el ADR-065 por qué y cuándo se quita.

## Escenarios

- Toda copia de `domutils` en el lock es 4.1.0 o posterior y toda copia de `css-what` es 8.1.0 o posterior.
- `npm audit --omit=dev` ya no muestra GHSA-42h4-gpjh-8xhf ni `css-what`.
- `npm test`, `npm run lint` y `npm run build` siguen en verde.

## Fuera de alcance

Los avisos de `minimatch` y otros que no pasan por esta cadena.
