# Propuesta — 132: ingreso con código según el Design

**Issue:** #132 (DCC-40) · **Spec padre:** #129, historias 12 a 18 · **Rama:** `feature/132-ingreso-codigo`

## Por qué

El ingreso funciona, pero no sigue el Design: la persona escribe `+57` a mano, acepta los textos con un interruptor, los fallos salen en diálogos del sistema, los textos tutean y un cliente nuevo no ve ninguna bienvenida.

## Qué cambia

- Pantallas de celular, código y bienvenida con los componentes de #131 y trato de usted.
- Prefijo +57 fijo y casilla obligatoria; los botones solo se activan con los datos completos.
- Estados visibles de envío, verificación y fallo, con la opción de pedir otro código.
- Bienvenida al cliente nuevo.

## Fuera de alcance

El backend de OTP, las demás pantallas del onboarding (rol y perfil de operador) y el resto de textos de la app (ticket de textos de #129).

## Rollback

Revertir el PR. Sin migración ni cambios de backend.
