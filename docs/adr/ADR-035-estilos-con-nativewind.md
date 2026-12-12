# ADR-035: los estilos del Design con NativeWind

**Fecha:** 7 de diciembre de 2026 (#130)
**Estado:** Aceptado
**Aplica a:** `app/global.css`, `app/tailwind.config.js`, `app/metro.config.js`, `app/src/lib/typography.json`, `app/src/lib/fonts.ts`, `app/src/lib/utils.ts`, `app/app.json` y `backend/src/lib/legal.ts`

## Contexto

El Design define colores, tipografía y un espaciado en pasos de 4 px. Las pantallas tenían estilos sueltos.

## Decisión

Se usa NativeWind 4, con los colores en `global.css` y la tipografía en `typography.json`. Hay tres ajustes que no son los de fábrica:

- **`inlineRem: 16` en Metro.** NativeWind usa 14, y con ese valor los pasos no son de 4 px.
- **La fuente fija el peso.** `font-medium` y `font-semibold` eligen una familia de fuente, y `fontWeight` está apagado en Tailwind. Con un peso encima de la familia, Android lo falsea o usa la fuente del sistema.
- **`cn` conoce los nombres del tema.** Sin eso, `tailwind-merge` toma `text-h2` por un color y `font-medium` por un peso, y borra clases que no chocan.

Cada peso de Archivo e Inter se importa por su propia ruta. Importar el paquete completo mete las 18 variantes en el APK.

## Consecuencias

- `font-bold` y las demás clases de peso de Tailwind no hacen nada; `font-medium` y `font-semibold` funcionan porque son nombres de familia. Un peso nuevo se agrega en `fonts.ts` y en `typography.json`.
- Un tamaño o una familia nuevos en `typography.json` llegan solos a Tailwind y a `cn`.
- `metro.config.js` no lleva `watchFolders` ni `nodeModulesPaths`. Desde el SDK 52, Expo detecta solo el monorepo y los configura. El diseño de cambio-008 todavía los pide, pero ya no hacen falta.
- `RolePickerScreen` todavía usa estilos sueltos.
- Las páginas legales del backend no usan NativeWind: `legal.ts` repite a mano los colores de `global.css`. Al cambiar un color, hay que cambiarlo en los dos. La prueba de `legal.routes.test.ts` solo mira cuatro de ellos en el HTML.
- `app.json` tampoco lee `global.css`: repite a mano el amarillo (icono adaptable) y el asfalto (arranque). `brand.test.ts` compara esos dos con los tokens. Los PNG de `app/assets/` llevan los colores dibujados y vienen del Design: al cambiar un color o la marca, se piden de nuevo, y la marca se cambia además en `BrandMark.tsx`.
