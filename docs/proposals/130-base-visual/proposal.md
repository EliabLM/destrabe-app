# Propuesta — 130: base visual del Design y pruebas de pantalla

**Issue:** #130 (DCC-38) · **Spec padre:** #129 · **Rama:** `feature/130-base-visual`

## Por qué

La app no tiene sistema de diseño: cada pantalla fija sus colores y su formato (`#1a73e8`, `es-CL`, `$ 50.000`). No hay pruebas de pantalla. Los tickets siguientes de #129 necesitan las dos cosas.

## Qué cambia

- Tokens del Design «Destrabe · Sistema de diseño y app» en `app/global.css` y `app/tailwind.config.js`, con NativeWind y react-native-reusables. Desde aquí la fuente de verdad del estilo es el código.
- Fuentes Archivo e Inter e iconos lucide.
- Un helper es-CO (pesos y fechas) y un mapa de estados del servicio y del pago.
- Jest + jest-expo + React Native Testing Library, con la API simulada en un solo lugar, en el job de checks rápidos del CI.
- La pantalla «Sin conexión» usa los tokens, con el mismo comportamiento.

## Fuera de alcance

Rehacer pantallas, el resto de componentes (ticket 2), cambiar textos a usted (ticket 10) y el modo oscuro.

## Rollback

Revertir el PR. Sin migración ni cambios de backend.
