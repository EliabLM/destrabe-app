# ADR-034: el estado del pago sale del backend, no del navegador

**Fecha:** 7 de julio de 2026 (cambio-008; #135, #172, #238, #239 y #237 la cambian)
**Estado:** Aceptado
**Aplica a:** `app/src/screens/client/PaymentScreen.tsx`, `app/src/lib/serverClock.ts`, `app/src/lib/useCountdown.ts`, el paso a Pagar la reserva en `ServiceDetailScreen` y `ServicesListScreen`, y la cuenta regresiva de `ActiveServiceScreen`

## Contexto

Con una pasarela real, el cliente paga en la página de la pasarela, en el navegador, y vuelve a la app a mano. La pasarela le avisa el resultado al backend por el webhook. En la demo se simula el resultado y no se abre el navegador. Desde #233 hay 10 minutos para pagar, y al vencer el backend libera al operador (ADR-050).

## Decisión

- **Los importes, el estado y la hora límite salen siempre del backend.** Vienen de `GET /services/:id`; el estado del pago, además, de las respuestas de simular y de reintentar. La app solo guarda en qué va la acción en curso y si ya abrió Wompi en esa pantalla.
- **Consulta cada 3 segundos mientras el servicio está por confirmar**, haya abierto Wompi o no. Así se entera de un pago hecho antes de cerrar la app, del vencimiento y del retiro del operador. No hay un límite aparte: la espera termina cuando el backend saca el servicio de por confirmar.
- **La verificación empieza cuando `openBrowserAsync` responde.** En Android responde al abrir el navegador, no al cerrarlo. Por eso esa respuesta no significa que la persona haya pagado.
- **Con Wompi, el navegador vuelve a una página del backend** (ADR-053). Esa vuelta solo dispara una consulta del backend a Wompi y pide volver a la app; no confirma nada. La app sigue leyendo el estado del backend y no cambia por esto.
- **La cuenta regresiva se recalcula cada segundo con la hora límite.** No resta de un contador, porque los relojes de JavaScript se pausan con la app en segundo plano. Pagar la reserva, Mis servicios, la pestaña Activo del operador (#239) y los plazos para cancelar y reportar (#249) usan la misma cuenta.
- **La hora es la del servidor.** La app guarda la diferencia entre la cabecera `Date` de las respuestas y el reloj del teléfono, para que un teléfono con la hora mal no dé por vencido un plazo vigente. Las diferencias de menos de 2 segundos no la cambian: la cabecera viene en segundos y la cuenta saltaría.
- **En cero no afirma que venció.** Mientras el backend no libere el servicio, quita los botones y dice que está revisando.
- **Vencimiento o retiro se distinguen por la hora límite.** El backend no dice por qué liberó el servicio. Si la hora límite ya pasó, la app dice que venció; si no, que el operador se retiró.
- **"No se le cobró nada" solo aparece si no abrió Wompi en esa pantalla, o si el último intento se rechazó.** En otro caso dice que un pago tardío queda para devolución.

## Consecuencias

- Tocar Pagar otra vez abre Wompi con la misma referencia: el backend reutiliza el intento abierto (ADR-051).
- Al aceptar, Pagar la reserva reemplaza al detalle en la navegación, sin leer antes el servicio. Si no hay red, esa pantalla lo dice y se recupera sola. Para volver se usa `popTo`, que abre el detalle aunque ya no esté. Con `goBack` llegaría a Mis servicios.
- Si el operador se retira y la persona vuelve cuando ya pasó la hora límite, lee que el plazo venció. Lo que puede hacer es lo mismo en los dos casos.
- Al reabrir la app, la pantalla no sabe si la persona ya había abierto Wompi: muestra otra vez el botón de pago mientras el pago siga pendiente.
- Falta que el backend consulte a Wompi cuando la persona vuelve (#237). Hoy el resultado depende del aviso.
