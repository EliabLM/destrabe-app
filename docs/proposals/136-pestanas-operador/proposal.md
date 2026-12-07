# Propuesta — 136: navegación del operador con 4 pestañas

**Issue:** #136 (DCC-44) · **Spec padre:** #129 (historia 49) · **Rama:** `feature/136-pestanas-operador`

## Por qué

El operador abre en Disponible y no tiene cómo llegar a Cercanos ni a Activo.

## Qué cambia

- El operador navega con 4 pestañas abajo: Disponible, Cercanos, Activo y Cuenta, con la barra del Design.
- El cliente conserva su pila; el botón «Cuenta» del encabezado pasa a ser un icono.
- Cercanos deja de consultar cada 10 s cuando la persona está en otra pestaña (con pestañas, la pantalla ya no se desmonta).

## Fuera de alcance

- Rehacer las pantallas del operador (#137): las pestañas muestran las actuales.
- Mover «Ser operador» dentro de Cuenta (#138): su botón sigue en el encabezado del cliente.
- Textos en usted de las pantallas existentes (#139).

## Rollback

Revertir el PR. Sin migración, sin cambios de backend ni dependencias nuevas.
