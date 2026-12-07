# Design — 132: ingreso con código según el Design

**Spec:** `docs/specs/132-ingreso-codigo/spec.md`.

## D1 — Pantallas

`PhoneScreen` (sin encabezado, con la cabecera oscura del logo) y `CodeScreen` se rehacen con `Input`, `Checkbox`, `Button` y `Alert`. El número válido lo decide `isColombianMobile` de `@destrabe/shared`, la misma regla del backend.

## D2 — Casilla con enlaces

`Checkbox` acepta `children` como texto enriquecido. En ese caso la casilla y el texto son hermanos, para que el lector de pantalla llegue a los enlaces; tocar el texto sigue marcando.

## D3 — Bienvenida

Reutiliza `ClientProfileScreen`. `authStore.login` recibe `{ welcome }`: con él deja `profileReady` en falso y `OnboardingStack` abre directo la bienvenida cuando el rol es cliente. «Ir al inicio» guarda la marca `destrabe.welcomed.<userId>` (no se borra al cerrar sesión) y pone `profileReady`. `RootStack` no cambia.

Si la app se cierra antes de tocar «Ir al inicio», la sesión restaurada va directo al inicio.

## D4 — Pruebas

Jest en `app/__tests__/screens/`, con `fakeApi`. `fakeApi` gana las cabeceras de respuesta (el token llega en `set-auth-token`) y el cuerpo enviado.
