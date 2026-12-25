# ADR-032: la app se actualiza con consultas periódicas

**Fecha:** 7 de julio de 2026 (cambio-008; #133, #134, #136, #137, #171, #179, #238 y #239 la amplían)
**Estado:** Aceptado
**Aplica a:** `app/src/lib/usePolling.ts`, `app/src/lib/servicesPager.ts`, `app/src/lib/activeService.ts`, `app/src/components/QuoteSheet.tsx` y las pantallas `ServicesListScreen`, `ServiceDetailScreen`, `NearbyServicesScreen`, `PaymentScreen` y `ActiveServiceScreen`

## Contexto

El cliente espera cotizaciones y el operador espera solicitudes. El volumen de la demo es bajo, y un canal en tiempo real era más trabajo del que hacía falta.

## Decisión

La app pregunta cada cierto tiempo, solo con la pantalla a la vista:

| Pantalla      | Cada cuánto | Cuándo                                                                    |
| ------------- | ----------- | ------------------------------------------------------------------------- |
| Detalle       | 5 segundos  | Mientras el servicio no ha terminado, o si no cargó por falta de conexión |
| Cercanos      | 10 segundos | Con un punto elegido en el mapa                                           |
| Mis servicios | 5 segundos  | Solo para recuperarse de la falta de conexión                             |
| Pagar reserva | 3 segundos  | Mientras el servicio está por confirmar, o si no cargó por falta de red   |
| Activo        | 5 segundos  | Solo con el servicio por confirmar; si no, consulta al abrir la pestaña   |

Lo propio del pago está en el [ADR-034](./ADR-034-verificar-el-pago-en-la-app.md). Las cuentas regresivas de Mis servicios y de Activo bajan cada segundo sin consultar.

- **Una respuesta vieja no pisa una más nueva.** El detalle y Pagar la reserva numeran sus consultas, Cercanos solo acepta la del punto elegido y Mis servicios descarta las de otra sesión, otro usuario o una carga anterior. El estimado de la cotización solo se muestra si corresponde al importe escrito.
- **Cercanos tiene una sola consulta en curso por punto.** La respuesta lenta se muestra, y la de un punto que ya no está elegido se descarta. Al enviar una cotización con una consulta en curso, la lista se pide otra vez cuando esa termina, porque pudo salir antes de la cotización.
- **Activo abre con la lista y espera con el detalle (#239).** Al abrir pide `GET /api/operator/services` sin filtro de estado y toma el servicio activo o, si no hay, el que está por confirmar. Con una consulta por estado, un servicio que se confirma entre las dos no saldría en ninguna. Mientras espera, pide solo `GET /services/:id`, porque su estado dice qué pasó: activo, liberado (`PENDING`, `QUOTED` o 404) o cancelado. Al confirmarse vuelve a pedir la lista, que es la que trae el nombre y el teléfono (ADR-021).
- **Activo numera sus cargas, consultas y retiros.** Una respuesta que salió antes del retiro se descarta, y durante el retiro no se consulta. Si el retiro falla sin respuesta o con un 5xx y después el servicio aparece liberado, se trata como un retiro.
- **La cuenta regresiva no decide nada.** Usa `payment.dueAt` y la hora del servidor, como la del cliente (ADR-034). Al llegar a cero dice que se está revisando el pago y sigue consultando: el barrido del servidor puede tardar (ADR-050).
- **Si falla una actualización, los datos en pantalla se quedan** en el detalle, en Cercanos, en Activo por confirmar y al pedir más en Mis servicios. No pasa en dos casos: al refrescar o volver a Mis servicios, la lista se vacía antes de pedirla; en Activo sin un servicio por confirmar, la carga y el aviso de fallo reemplazan la tarjeta.
- **En Mis servicios, el reintento automático no quita el aviso**, para que no parpadee. Si lo pide la persona, el aviso se quita y se ve la carga.

## Consecuencias

- Los cambios tardan hasta un intervalo en verse. En Activo, el operador ve el desenlace solo si la app seguía abierta: si la cerró mientras esperaba y lo liberaron, al abrirla ve que no tiene un servicio activo.
- Activo pide hasta 100 servicios, el máximo de la lista, ordenados por fecha de creación. Uno sin terminar con 100 más nuevos no se vería.
- En Cercanos, mientras una consulta no responde no sale otra del mismo punto. Si la red no responde, vence a los 15 segundos, la pantalla avisa y la siguiente sale en el turno que sigue, así que se pregunta cada 20 segundos.
- Una consulta periódica nueva debe parar al salir de la pantalla y descartar las respuestas viejas. `usePolling` hace lo primero, evita dos consultas a la vez y devuelve el fallo de la última que terminó (`null` si salió bien). No muestra ningún aviso: eso le toca a la pantalla. Mis servicios no usa ese valor, porque su lista guarda su propio error.
- Con la lista de Mis servicios ya cargada, la falta de red se nota al volver a la pantalla, al refrescar o al pedir más.

## Alternativa descartada

Socket.io en la demo: se dejó para cuando haya chat y seguimiento en vivo (ADR-004).
