# Design — 130: base visual del Design y pruebas de pantalla

**Spec:** `docs/specs/130-base-visual/spec.md`.

## D1 — Estilos

NativeWind 4 (Tailwind 3), con `inlineRem: 16` en `metro.config.js` (el valor por defecto de NativeWind en el teléfono es 14, que rompe la escala de 4 px). Variables HSL en `global.css`; nombres semánticos en `tailwind.config.js`. Solo modo claro.

La fuente fija el peso: se usan `font-sans`, `font-medium`, `font-semibold`, `font-heading-semibold`, `font-heading` y `font-heading-black`, no `font-bold` sobre una fuente.

## D2 — react-native-reusables

No es una librería: son componentes copiados al repo. `components.json`, `cn()` en `src/lib/utils.ts`, `PortalHost` en `App.tsx` y los componentes `Text`, `Button` e `Icon` en `src/components/ui/`. El ticket 2 agrega el resto y las variantes que falten.

## D3 — Fuentes

`@expo-google-fonts/archivo` e `inter` con `useFonts` en `App.tsx`. La lista vive en `src/lib/fonts.ts` y sus nombres son los de `tailwind.config.js`.

## D4 — Formato y estados

`src/lib/format.ts` (`formatCop`, `formatDate`) sin `Intl`, para que Hermes y Node den el mismo texto. Reemplaza a `formatCop` de `paymentFlow` y a `formatCOP` de `quoteAmount`. `src/lib/status.ts` con `SERVICE_STATUS` y `PAYMENT_STATUS`.

## D5 — Pruebas

- Vitest sigue para la lógica (`app/__tests__/*.test.ts`).
- Jest para pantallas (`app/__tests__/screens/*.test.tsx`). Las extensiones separan los dos runners.
- `app/__tests__/helpers/fakeApi.ts` cambia el adaptador de la instancia `api` de axios: las funciones `api*.ts` y los interceptores corren de verdad, y una petición no prevista falla la prueba.
