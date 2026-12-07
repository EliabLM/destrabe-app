# Design — 134: Detalle del servicio, cotizaciones y cancelar la solicitud

**Spec:** `docs/specs/134-detalle-servicio/spec.md`.

## D1 — Datos que ya existen

No cambia el backend. La cotización aceptada es la de `GET /services/:id/quotes` cuyo id es `service.acceptedQuoteId`.

- **Nombre del operador.** La historia 29 lo pide, pero la API no lo envía en las cotizaciones y la app no se lo pide al operador al registrarse. Se muestra vehículo y placa, como el Design.
- **Motivo de cancelación.** La historia 37 lo pide «si lo hay»: el backend no guarda ninguno.

## D2 — Consulta periódica

Cada 5 s con la pantalla a la vista mientras el servicio no ha terminado (también Activo, para ver el pago y el cierre). Además se consulta al volver a la pantalla. Una respuesta vieja que llega tarde no pisa a una más nueva. Si una consulta falla con datos en pantalla, se conservan.

## D3 — Diferencias con los tableros

- C31 no dibuja «Cancelar solicitud», pero el issue la pide también en Cotizado.
- No hay tablero para la confirmación de cancelar, el pago rechazado, Completado ni los fallos de carga: siguen el patrón de los demás.
- Los 15 minutos del aviso son el valor por defecto de `SERVICE_TIMEOUT_MINUTES`, como en #133.

## D4 — Pago

Solo se quitan las líneas de comisión y de lo que recibe el operador (REQ-DS-019). El resto de la pantalla es de #135.

## D5 — Pruebas

Jest en `app/__tests__/screens/ServiceDetailScreen.test.tsx`, montando `ClientStack` abierto en el detalle, con `fakeApi`.
