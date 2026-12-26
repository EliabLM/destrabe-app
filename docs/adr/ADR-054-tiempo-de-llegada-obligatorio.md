# ADR-054: el tiempo de llegada se exige al cotizar

**Fecha:** 25 de diciembre de 2026 (#244)
**Estado:** Aceptado
**Aplica a:** `createQuoteSchema` en `shared`, `POST /services/:id/quotes`, la columna `Quote.estimatedMinutes` y la hoja de cotizar de la app

## Contexto

El spec #228 permite que el cliente reporte que el operador no llegó desde la hora del pago, más los minutos que el operador estimó, más 15. El dato era opcional y la API aceptaba cualquier entero positivo. Con un número muy alto, el cliente nunca podría reportar.

## Decisión

- **`estimatedMinutes` es obligatorio al cotizar, entre 5 y 120.** Los límites están en `shared` (`QUOTE_ARRIVAL_MIN_MINUTES` y `QUOTE_ARRIVAL_MAX_MINUTES`) y los usan la API y la app. El máximo limita cuánto espera el cliente para reportar. Dos horas alcanzan para los 25 km, el radio más amplio con que se buscan servicios cercanos, incluso con tráfico. El mínimo evita prometer una llegada casi inmediata.
- **La columna sigue admitiendo nulos.** La regla se aplica al escribir. Ver y aceptar una cotización no valida sus minutos, igual que no se valida el importe mínimo de las cotizaciones viejas (#240).
- **La hoja de cotizar le dice al operador para qué se usa el dato** antes de enviarlo.

## Consecuencias

- La hora de reporte cuenta con minutos nulos y con valores guardados fuera del rango (ADR-058).
- Una versión anterior de la app que no envíe los minutos recibe 400. La app se publica junto con el backend.
- La ayuda de la hoja toma los 15 minutos de margen de `NO_SHOW_MARGIN_MINUTES`, la misma constante que usa el backend (#245).

## Alternativas descartadas

- Columna obligatoria con un valor por defecto: no se distinguiría lo que dijo el operador de lo que se inventó.
- Usar 30 minutos cuando el operador no responde: lo podrían reportar por un tiempo que no indicó.
