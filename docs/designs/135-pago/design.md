# Design — 135: Pago según el Design, con reintentar o cancelar

**Spec:** `docs/specs/135-pago/spec.md`.

## D1 — El estado sale del servicio

`GET /services/:id` es la única fuente: la vista depende de `payment.status` y `service.status`. La app solo guarda en qué va la acción en curso (procesando, abriendo, verificando, sigue pendiente). El vehículo del resumen sale de `GET /services/:id/quotes`; si falla, se muestra solo el tipo.

## D2 — Volver desde MercadoPago

La preferencia no tiene `back_urls`: el cliente vuelve a mano. En Android `openBrowserAsync` resuelve al abrir, así que la verificación empieza ahí y sigue al volver. Al cumplirse los 5 minutos se consulta una vez más antes de decir que sigue pendiente.

## D3 — Flag `reintentoPago`

El backend de #81 sigue protegiendo `retry` y la cancelación de un servicio `ACTIVE` con ese flag. La app no lo lee (sin flags en features nuevas): muestra los botones y, si el backend los rechaza, lo dice. **Producción necesita `reintentoPago` en `FEATURE_FLAGS`.**

## D4 — Diferencias con los tableros

- C40, C41 y C46 dibujan la comisión; se quita (decisión del 7-dic).
- C45 dice "Reintentar"; el issue pide "Consultar de nuevo" para no pagar dos veces, y el texto cambia con él.
- C46 pone en negrita el fallo de MercadoPago; la app antepone siempre "No pudimos iniciar el pago." para que sirva con cualquier causa.
- Sin tablero: carga, fallo de carga, confirmación de cancelar y servicio cancelado. Siguen el patrón del detalle.

## D5 — Pruebas

Jest en `app/__tests__/screens/PaymentScreen.test.tsx`, montando `ClientStack` abierto en Pago, con `fakeApi` y `expo-web-browser` simulado.
