# Proposal — 137: pantallas del operador según el Design

**Issue:** #137 · **Spec padre:** #129, historias 50 a 59.

## Problema

El operador ve el total del cliente en lugar de lo que recibe. Sus pantallas no siguen el Design aprobado, no muestran carga, vacío ni error, y repiten el título bajo el encabezado que añadió #136.

## Propuesta

- Rehacer Perfil de operador, Disponibilidad, Servicios cercanos (con la hoja de cotizar) y Servicio activo con los componentes del Design y todos sus estados.
- Un cambio de contrato en el backend: el neto estimado al cotizar, calculado con la misma función que crea el Payment.

## Fuera de alcance

Calificación de operadores, pantalla "Tu rol", Cuenta (#138) y los textos del resto de la app (#139).
