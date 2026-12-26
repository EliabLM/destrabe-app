# ADR-061: la app informa los plazos y el backend decide al cancelar

**Fecha:** 25 de diciembre de 2026 (#249)
**Estado:** Aceptado
**Aplica a:** `app/src/components/ActiveServiceView.tsx`, `CancelledServiceView.tsx`, `RefundCard.tsx` y `SupportButton.tsx`, `app/src/screens/RefundsScreen.tsx`, `app/src/navigation/OperatorAccountStack.tsx`, `refundCases` en `GET /services/:id`, `dueDate`, `serviceType` y `serviceCreatedAt` en `GET /api/me/refund-cases` y `amount` en el 409 `PENDING_REFUND`

## Contexto

El backend cancela un servicio pagado, recibe el reporte de no llegada y abre los casos de devolución (ADR-055, ADR-057 y ADR-058). El cliente necesita saber antes de confirmar si recupera la reserva, y después, cuánto se le debe y para cuándo.

## Decisión

- **La cuenta regresiva informa; la regla se consulta al tocar "Cancelar servicio".** La pantalla lee una vez `refundableUntil` y `reportableFrom`, que no cambian mientras el servicio está activo, y cuenta con la hora del servidor (ADR-034). La pregunta se arma con una consulta nueva a `GET /services/:id/cancellation`, no con la cuenta.
- **La app envía la regla que mostró.** Si el backend responde `REFUND_CHANGED`, la pregunta se repite con la regla que trae la respuesta. La app no reintenta sola.
- **Después de un fallo se vuelve a leer el servicio.** Si la cancelación llegó y la respuesta se perdió, la persona ve el servicio cancelado y no el fallo.
- **El servicio cancelado después de pagar se reconoce por `cancelledBy`.** Solo lo escriben la cancelación y el reporte (ADR-055). Sin él, el detalle muestra la vista de una solicitud cancelada.
- **"No hubo devolución" sale de que no haya un caso por la reserva.** Un caso por un pago tardío o doble se muestra aparte y no cuenta para eso.
- **El detalle trae los casos del servicio.** Los reciben el cliente dueño y el administrador; el operador, no. No llevan la nota ni quién los cerró.
- **La fecha máxima la calcula el backend** con `refundDueDate`, la misma función de la lista del administrador (ADR-060). Viaja como día (`AAAA-MM-DD`), así que la app la muestra igual en cualquier zona horaria.
- **La pestaña Cuenta del operador tiene su propia pila.** Quien fue cliente puede tener devoluciones (ADR-057) y las ve desde ahí.
- **"Escribir a Destrabe" también está al final de Mis devoluciones.** Usa el número y las reglas del ADR-059, sin un mensaje escrito.

## Consecuencias

- La app no comprueba si el operador canceló más rápido que cada 5 segundos, que es lo que tarda la consulta del detalle (ADR-032).
- El 409 `PENDING_REFUND` suma solo pesos. Un cobro en otra moneda bloquea el borrado, pero no entra en `amount`.
- Un cobro `REFUND_PENDING` sin caso (ADR-057) se ve en el aviso del detalle, pero no en Mis devoluciones hasta que el barrido abra su caso.
- Una app nueva con un backend anterior a #249 no recibe `refundCases` y diría que no hubo devolución. El backend se despliega primero.

## Alternativas descartadas

- Decidir en la app con la cuenta regresiva: un segundo de diferencia prometería una devolución que no existe.
- Buscar los casos del servicio en `GET /api/me/refund-cases`: viene por páginas.
- Calcular la fecha máxima en la app: dos lugares con los festivos.
