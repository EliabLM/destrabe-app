# Propuesta — 244: pedir el tiempo estimado de llegada al cotizar

**Issue:** #244 · **Spec padre:** #228 · **Rama:** `feature/244-tiempo-de-llegada`

## Por qué

El cliente podrá reportar que el operador no llegó (#245). La hora desde la que puede hacerlo sale de los minutos que el operador indicó al cotizar. Hoy ese dato es opcional y la API acepta cualquier entero positivo: sin él no hay hora, y con un número enorme el reporte no se podría usar.

## Qué cambia

- La API y la app exigen los minutos al cotizar, entre 5 y 120.
- La hoja de cotizar le explica al operador para qué se usan.
- Las cotizaciones guardadas sin ese dato, o fuera del rango, se siguen viendo y aceptando.

## Alternativas descartadas

- Hacer obligatoria la columna en la base: habría que inventar un tiempo para las cotizaciones viejas.
- Calcular el tiempo con la distancia: no cuenta el tráfico ni lo que el operador tiene pendiente.

## Fuera de alcance

El reporte y los 30 minutos que se usan en los servicios sin el dato (#245).

## Rollback

Volver a la versión anterior. No hay migración.
