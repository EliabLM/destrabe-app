# Design — 250: pantallas del operador para cancelar y ver cancelaciones

**Spec:** `docs/specs/250-pantallas-operador-cancelar/spec.md`. Cambia la app y lo que la API entrega al operador. Sin migraciones.

## D1 — Qué ve el operador (backend)

`serviceAccess.ts` decide con `seesClientData`: pago `CONFIRMED` y servicio distinto de `CANCELLED`. La usan el detalle y la lista. La forma de la lista no cambia, porque la app la valida con un esquema estricto (ADR-021).

`toOperatorCancelledView` es la vista previa más `cancelledAt` y `cancelledBy`. La usan el detalle y la respuesta de cancelar.

`readOperatorReport`, en `noShowReport.ts`, arma el motivo con la misma cuenta que decide desde cuándo se reporta (`noShowReportableFrom`). Es una consulta aparte y solo corre para el operador de un servicio cancelado.

## D2 — Consulta y desenlaces (app)

`lib/activeService.ts`: `loadActive` abre la pestaña y `checkActive` responde cada consulta. Devuelven el servicio, un desenlace (`Ending`) o `null`. Un desenlace sale siempre de la misma función, `endingOf`, tanto si el servicio estaba activo como por confirmar.

## D3 — Con la app cerrada

`loadActive` ya pide la lista. Si no hay servicio activo ni por confirmar, toma el cancelado con pago más reciente y consulta su detalle. Lo muestra si lo canceló o reportó el cliente hace menos de 24 horas y el operador no lo ha cerrado. Al tocar "Ver servicios cercanos" se guarda su id en `secureStorage`.

## D4 — Cancelar

`cancelService` envía `expectedRefund: FULL` sin consultar antes `GET /services/:id/cancellation`: para el operador la devolución es siempre completa (ADR-055), y si la regla cambiara el servidor responde 409 y no cancela. Una referencia corta el segundo toque (ADR-033).

## D5 — Contacto

`lib/support.ts` lee `EXPO_PUBLIC_SUPPORT_WHATSAPP` y arma `https://wa.me/<número>?text=…`. Acepta espacios y `+`; exige de 11 a 15 dígitos, porque sin código de país el enlace abre otro número.

## Diferencias con el Design

- Se conserva "Pago confirmado. Ya puede salir." (#239), que el Design de esta fila no dibuja.
- La hoja de cotizar conserva la ayuda con el rango de minutos (#244).
