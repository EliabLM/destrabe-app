# Proposal — 138: Cuenta, borrado, Ser operador y pantallas de sistema

**Issue:** #138 · **Spec padre:** #129, historias 46 a 48 y 60 a 68.

## Problema

Cuenta, el canje de invitación y las pantallas de sistema no siguen el Design aprobado, tutean y confirman con `Alert.alert`. "Ser operador" sigue en el encabezado y Sin conexión solo se recupera si la persona toca "Reintentar".

## Propuesta

- Rehacer Cuenta y Ser operador (dentro de Cuenta) con los componentes del Design y todos sus estados.
- Rehacer arranque, Sin conexión (con recuperación sola), administrador y configuración incompleta.

## Fuera de alcance

Logo definitivo, cambios en el backend, textos del resto de la app y legales (#139).
