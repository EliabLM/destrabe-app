# ADR-032: la app se actualiza con consultas periódicas

**Fecha:** 7 de julio de 2026 (cambio-008; #133, #134, #136, #137, #171, #179 y #238 la amplían)
**Estado:** Aceptado
**Aplica a:** `app/src/lib/usePolling.ts`, `app/src/lib/servicesPager.ts`, `app/src/components/QuoteSheet.tsx` y las pantallas `ServicesListScreen`, `ServiceDetailScreen`, `NearbyServicesScreen` y `PaymentScreen`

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
| Activo        | No repite   | Consulta al abrir la pestaña                                              |

Lo propio del pago está en el [ADR-034](./ADR-034-verificar-el-pago-en-la-app.md). La cuenta regresiva de Mis servicios baja cada segundo sin consultar.

- **Una respuesta vieja no pisa una más nueva.** El detalle y Pagar la reserva numeran sus consultas, Cercanos solo acepta la del punto elegido y Mis servicios descarta las de otra sesión, otro usuario o una carga anterior. El estimado de la cotización solo se muestra si corresponde al importe escrito.
- **Cercanos tiene una sola consulta en curso por punto.** La respuesta lenta se muestra, y la de un punto que ya no está elegido se descarta. Al enviar una cotización con una consulta en curso, la lista se pide otra vez cuando esa termina, porque pudo salir antes de la cotización.
- **Si falla una actualización, los datos en pantalla se quedan** en el detalle, en Cercanos y al pedir más en Mis servicios. No pasa en dos casos: al refrescar o volver a Mis servicios, la lista se vacía antes de pedirla; en Activo, la carga y el aviso de fallo reemplazan la tarjeta.
- **En Mis servicios, el reintento automático no quita el aviso**, para que no parpadee. Si lo pide la persona, el aviso se quita y se ve la carga.

## Consecuencias

- Los cambios tardan hasta un intervalo en verse. En Activo, el operador ve el pago confirmado al volver a abrir la pestaña.
- En Cercanos, mientras una consulta no responde no sale otra del mismo punto. Si la red no responde, vence a los 15 segundos, la pantalla avisa y la siguiente sale en el turno que sigue, así que se pregunta cada 20 segundos.
- Una consulta periódica nueva debe parar al salir de la pantalla y descartar las respuestas viejas. `usePolling` hace lo primero, evita dos consultas a la vez y devuelve el fallo de la última que terminó (`null` si salió bien). No muestra ningún aviso: eso le toca a la pantalla. Mis servicios no usa ese valor, porque su lista guarda su propio error.
- Con la lista de Mis servicios ya cargada, la falta de red se nota al volver a la pantalla, al refrescar o al pedir más.

## Alternativa descartada

Socket.io en la demo: se dejó para cuando haya chat y seguimiento en vivo (ADR-004).
