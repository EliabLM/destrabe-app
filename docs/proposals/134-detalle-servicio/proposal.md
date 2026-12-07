# Propuesta — 134: Detalle del servicio, cotizaciones y cancelar la solicitud

**Issue:** #134 (DCC-42) · **Spec padre:** #129, historias 28 a 38 · **Rama:** `feature/134-detalle-servicio`

## Por qué

El detalle usa el estilo base: muestra el estado en inglés, dice «Transfer», avisa con diálogos del sistema, confunde un servicio que no cargó con uno que no existe y no deja cancelar la solicitud, aunque el backend ya lo permite. En Pago, el cliente además ve la comisión.

## Qué cambia

- Detalle según el Design (tableros C30 a C39), con `ServiceCard`, `QuoteCard`, esqueleto y estados de error.
- Aceptar una cotización con avisos propios para precio cambiado y cotización no disponible.
- «Cancelar solicitud» en Pendiente y Cotizado, con confirmación.
- Pago deja de mostrar la comisión y lo que recibe el operador.

## Fuera de alcance

El resto de Pago (#135), el operador y los textos de otras pantallas. Sin cambios de backend.

## Rollback

Revertir el PR. Sin migración ni dependencias nuevas.
