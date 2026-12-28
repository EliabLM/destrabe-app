# Propuesta — 289: punto de referencia en la recogida y el destino

**Issue:** #289 · **Rama:** `feature/289-punto-referencia` · **Padre:** #284 · **Decisiones:** ADR-021, ADR-022, ADR-063

## Por qué

El operador llega a unas coordenadas, pero el cliente sabe cómo describir el sitio: «frente a la bomba Terpel». Sin esa indicación, el operador llama o se equivoca de lugar.

## Qué cambia

- Cada punto admite un texto opcional de hasta 80 caracteres: `originReference` y `destReference`.
- El operador no lo recibe en la vista previa, en un servicio por confirmar ni en uno cancelado. Con la reserva pagada lo ve en su servicio activo, junto al punto.
- La pantalla de nuevo servicio pide el texto debajo del punto seleccionado, con contador.
- Al eliminar la cuenta del cliente, el texto se borra.

## Fuera de alcance

Vehículo (#288), fotos (#295), kilómetros y mapa del operador (#292).

## Rollback

Desplegar la imagen anterior. La migración solo agrega dos columnas nulas.
