# ADR-025: varias ofertas por servicio, una por operador

**Fecha:** 18 de noviembre de 2026 (#14, #15); ampliado el 26 de diciembre de 2026 (#233)
**Estado:** Aceptado
**Aplica a:** `backend/src/routes/quotes.routes.ts`, `GET /services/nearby` y la tabla `Quote`

## Contexto

El cliente debe poder comparar ofertas. Antes, con la primera cotización el servicio desaparecía para los demás operadores, y un mismo operador podía cotizar sin límite.

## Decisión

- Un servicio admite cotizaciones mientras esté `PENDING` o `QUOTED` y no haya vencido.
- Cada operador tiene una sola cotización por servicio. Si cotiza otra vez, la nueva reemplaza a la anterior. Solo cotiza un operador disponible.
- `/services/nearby` muestra los dos estados con su número de cotizaciones, sin los servicios que ese operador ya cotizó.

## Consecuencias

- Como el precio puede cambiar, la aceptación exige el importe que el cliente vio ([ADR-011](./ADR-011-aceptar-con-importe-visto.md)).
- La consulta de cercanos usa el índice parcial `Service_open_origin_geog_idx` para acotar por la ubicación exacta con un margen, y después filtra por la ubicación que se muestra ([ADR-021](./ADR-021-datos-que-ve-el-operador.md)). Si cambian el filtro de estado o la expresión del punto, Postgres deja de usarlo y hay que crear otro índice en una migración. Prisma no lo muestra en el esquema.
- Al liberar un servicio por confirmar ([ADR-050](./ADR-050-liberar-al-operador-sin-pago.md)) se borra la cotización del operador liberado. Así la solicitud le vuelve a aparecer en `/services/nearby` y puede cotizar otra vez.
