# ADR-034: el estado del pago sale del backend, no del navegador

**Fecha:** 7 de julio de 2026 (cambio-008; #135 la amplía el 7 de diciembre y #172 después)
**Estado:** Aceptado
**Aplica a:** `app/src/screens/client/PaymentScreen.tsx` y el paso a Pago en `app/src/screens/client/ServiceDetailScreen.tsx`

## Contexto

Con una pasarela real, el cliente paga en la página de la pasarela, en el navegador, y vuelve a la app a mano. La pasarela le avisa el resultado al backend por el webhook. En la demo se simula el resultado y no se abre el navegador.

## Decisión

- **El importe y el estado del pago salen siempre del backend.** El importe viene de `GET /services/:id`. El estado también, y además de las respuestas de simular y de reintentar el pago. La app solo guarda en qué va la acción en curso.
- **La verificación empieza cuando `openBrowserAsync` responde.** En Android responde al abrir el navegador, no al cerrarlo. Por eso esa respuesta no significa que la persona haya pagado.
- **Consulta cada 3 segundos durante 5 minutos.** Los relojes se pausan con la app en segundo plano, así que al terminar consulta una vez más antes de decir que sigue pendiente. Si una consulta falla, espera a la siguiente.
- **"Consultar de nuevo" solo consulta.** No inicia otro cobro, para no pagar dos veces.
- **Tras aceptar, la app lee el servicio para abrir Pago**, porque el pago se crea en el backend al aceptar.

## Consecuencias

- La pantalla de espera no ofrece pagar, pero la persona puede volver al servicio, abrir Pago e iniciar otro cobro mientras el primero siga pendiente.
- Al aceptar, Pago reemplaza al detalle en la navegación. Para volver se usa `popTo`, que abre el detalle aunque ya no esté. Con `goBack` llegaría a Mis servicios.
- Si la lectura después de aceptar falla, el detalle recuerda la cotización aceptada: avisa que falta el pago y quita Aceptar y Cancelar mientras el servidor no muestre el nuevo estado. Ese recuerdo vive solo en la pantalla: se pierde al desmontarla (#172).
