# Spec — 188: corregir los avisos de dependencias sin cambiar de versión mayor

**Issue:** #188 · **Tipo:** chore

## Qué cambia

`npm audit --omit=dev` marca `cross-spawn` 7.0.6 y `terser` 5.48.0. Los dos tienen una versión corregida dentro de los rangos que ya piden los paquetes que los usan. En `package-lock.json` cambian solo esas dos entradas; ningún `package.json` ni el código cambian.

## REQ-188-001: versiones corregidas

```gherkin
Escenario: cross-spawn
  Dado el package-lock.json del repo
  Entonces toda copia de cross-spawn es 7.1.1 o posterior

Escenario: terser
  Dado el package-lock.json del repo
  Entonces toda copia de terser es 5.51.3 o posterior
```

## REQ-188-002: sin cambios de versión mayor

Prisma, Expo y React Native quedan en la versión que ya tenían, y `expo-doctor` sigue en verde.

## Fuera de alcance

Los avisos de `effect`, `minimatch` y `css-what`: corregirlos obliga a forzar con `overrides` una versión que el paquete que los usa no pide.
