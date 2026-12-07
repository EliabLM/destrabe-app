# Propuesta — 133: Mis servicios y Nuevo servicio según el Design

**Issue:** #133 (DCC-41) · **Spec padre:** #129, historias 19 a 27 · **Rama:** `feature/133-mis-servicios`

## Por qué

Las dos pantallas del cliente usan el estilo base: muestran el estado en inglés, dicen «Transfer», no avisan que no hay conexión y los fallos salen en diálogos del sistema.

## Qué cambia

- Mis servicios con `ServiceCard`, esqueleto, estado vacío, sin conexión, fallo y fallo de la página siguiente.
- Nuevo servicio con `ToggleGroup`, `MapPicker`, contador de la descripción y envío sin duplicar. Trato de usted.
- El marcador del mapa pasa de punto a pin, como lo dibuja el Design.

## Fuera de alcance

Detalle del servicio, pantallas del operador, mover «Ser operador» a Cuenta y los textos del resto de la app (otros tickets de #129). Sin cambios de backend.

## Rollback

Revertir el PR. Sin migración ni dependencias nuevas.
