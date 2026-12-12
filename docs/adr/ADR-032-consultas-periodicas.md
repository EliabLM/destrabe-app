# ADR-032: la app se actualiza con consultas periódicas

**Fecha:** 7 de julio de 2026 (cambio-008; #133, #134, #136 y #137 la amplían)
**Estado:** Aceptado
**Aplica a:** `app/src/lib/usePolling.ts`, `app/src/lib/servicesPager.ts`, `app/src/components/QuoteSheet.tsx` y las pantallas `ServicesListScreen`, `ServiceDetailScreen` y `NearbyServicesScreen`

## Contexto

El cliente espera cotizaciones y el operador espera solicitudes. El volumen de la demo es bajo, y un canal en tiempo real era más trabajo del que hacía falta.

## Decisión

La app pregunta cada cierto tiempo, solo con la pantalla a la vista:

| Pantalla      | Cada cuánto | Cuándo                                                                    |
| ------------- | ----------- | ------------------------------------------------------------------------- |
| Detalle       | 5 segundos  | Mientras el servicio no ha terminado, o si no cargó por falta de conexión |
| Cercanos      | 10 segundos | Con un punto elegido en el mapa                                           |
| Mis servicios | 5 segundos  | Solo para recuperarse de la falta de conexión                             |
| Activo        | No repite   | Consulta al abrir la pestaña                                              |

El pago tiene su propia espera ([ADR-034](./ADR-034-verificar-el-pago-en-la-app.md)).

- **Una respuesta vieja no pisa una más nueva.** El detalle numera sus consultas, Cercanos solo acepta la última que pidió y Mis servicios descarta las de otra sesión, otro usuario o una carga anterior. El estimado de la cotización solo se muestra si corresponde al importe escrito.
- **Si falla una actualización, los datos en pantalla se quedan** en el detalle, en Cercanos y al pedir más en Mis servicios. No pasa en dos casos: al refrescar o volver a Mis servicios, la lista se vacía antes de pedirla; en Activo, la carga y el aviso de fallo reemplazan la tarjeta.
- **En Mis servicios, el reintento automático no quita el aviso**, para que no parpadee. Si lo pide la persona, el aviso se quita y se ve la carga.

## Consecuencias

- Los cambios tardan hasta un intervalo en verse. En Activo, el operador ve el pago confirmado al volver a abrir la pestaña.
- En Cercanos, una respuesta que tarda más de 10 segundos se descarta, porque ya salió la siguiente consulta. También se descartan los errores: si la red no responde, cada consulta vence a los 15 segundos y la pantalla no avisa (#179).
- Una consulta periódica nueva debe parar al salir de la pantalla y descartar las respuestas viejas. `usePolling` hace lo primero y evita dos consultas a la vez, pero se traga los fallos (#171).
- Con la lista de Mis servicios ya cargada, la falta de red se nota al volver a la pantalla, al refrescar o al pedir más.

## Alternativa descartada

Socket.io en la demo: se dejó para cuando haya chat y seguimiento en vivo (ADR-004).
