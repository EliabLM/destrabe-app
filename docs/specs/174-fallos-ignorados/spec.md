# Spec — 174: dejar explícitos los dos fallos que la app ignora

**Issue:** #174 · **Tipo:** chore

## Qué cambia

Cerrar sesión (`authStore`) y leer los feature flags (`featuresStore`) ignoran un fallo a propósito, con un `catch` vacío que solo un comentario explica. Cada uno pasa a tener un manejador con un nombre que dice qué se hace, y el comentario se borra.

El comportamiento no cambia.

## Escenarios

```gherkin
Escenario: cerrar sesión sin red
  Dado una sesión abierta y el servidor sin responder
  Cuando la persona cierra sesión
  Entonces la sesión se borra del teléfono

Escenario: fallan los feature flags
  Dado unos flags guardados de la misma persona
  Cuando la consulta de flags falla
  Entonces siguen los flags guardados y lo guardado no se toca

Escenario: no se puede guardar la lectura nueva
  Dado que la consulta de flags responde y el teléfono no puede guardarla
  Cuando termina la carga
  Entonces quedan los flags nuevos y la carga no falla
```
