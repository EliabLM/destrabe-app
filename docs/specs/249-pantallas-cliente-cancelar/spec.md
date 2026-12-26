# Spec — 249: pantallas del cliente para cancelar, reportar y ver su devolución

**Basado en:** `docs/proposals/249-pantallas-cliente-cancelar/proposal.md` · **Capability:** `payment-lifecycle` y `app-cliente` (modificadas)

## REQ-PC-001: fecha máxima de la devolución

- Cada caso trae `dueDate` (`AAAA-MM-DD`): 3 días hábiles después del día en que se abrió, en hora de Colombia, con la misma función que usa la lista del administrador (#247). No cuentan sábados, domingos ni festivos de Colombia.
- `GET /api/me/refund-cases` agrega `dueDate`, `serviceType` y `serviceCreatedAt`.

## REQ-PC-002: el detalle trae los casos

- `GET /services/:id`, para el cliente dueño y el administrador, trae `refundCases`, del más reciente al más antiguo, sin nota ni quién lo cerró. El operador no los recibe.
- `refund` deja de contar un cobro cuando su caso ya está hecho: lo cambia #247.

## REQ-PC-003: servicio pagado

- Muestra el tiempo que queda para cancelar con devolución y la hora desde la que se puede reportar. Pasados los 5 minutos dice que no hay devolución.
- "Reportar que no llegó" se habilita a esa hora.
- "Cancelar servicio" consulta la regla al backend y pregunta. El texto depende de la respuesta: con devolución dice el valor, el plazo y hasta qué hora; sin devolución lo dice en el título y en el botón.
- Si el backend responde `REFUND_CHANGED`, no se cancela y se pregunta de nuevo con la regla actual.
- Reportar pregunta antes de enviar.
- Mientras se envía, los dos botones quedan deshabilitados. Un segundo toque no envía otra vez.
- Si falla, lo dice y deja reintentar. Si el servicio sí se alcanzó a cancelar, muestra el servicio cancelado y no el fallo.

## REQ-PC-004: servicio cancelado después de pagar

| Qué pasó                           | Qué dice                                               |
| ---------------------------------- | ------------------------------------------------------ |
| Canceló el cliente, con devolución | "Canceló el servicio. El operador ya no va en camino." |
| Canceló el cliente, sin devolución | "Canceló el servicio. No hubo devolución…"             |
| Canceló el operador                | "El operador canceló el servicio. No va a llegar…"     |
| El cliente reportó que no llegó    | "Reporte recibido…"                                    |

- La devolución muestra valor, estado, motivo y la fecha máxima, o la fecha en que se hizo.
- "Pedir otra grúa" abre una solicitud nueva.
- Los casos de pagos tardíos o dobles también se ven en el detalle, sea cual sea el estado del servicio.

## REQ-PC-005: Mis devoluciones

- Se abre desde Cuenta, también para quien pasó a ser operador. Lista valor, estado, motivo, fechas y el servicio. Trae más al pedirlas.
- Tiene estados de carga, vacío y error con reintento.

## REQ-PC-006: eliminar la cuenta

- El 409 `PENDING_REFUND` trae `amount`, la suma en pesos de lo pendiente. La app la muestra y ofrece "Ver mis devoluciones".

## REQ-PC-007: Escribir a Destrabe

- "Escribir a Destrabe" abre WhatsApp con el número de `EXPO_PUBLIC_SUPPORT_WHATSAPP`, con código de país. Está al final de Mis devoluciones. Sin número, o con uno que no es válido, el botón no aparece.

```gherkin
Escenario: la regla cambia mientras decide
  Dado un servicio pagado hace 4 minutos y 50 segundos
  Cuando la persona abre la confirmación y acepta 20 segundos después
  Entonces el servicio sigue activo
  Y ve "Cambió la devolución" y puede cancelar sin devolución o no cancelar

Escenario: el operador cancela
  Dado un servicio pagado con el detalle abierto
  Cuando el operador cancela
  Entonces el cliente lo ve en pocos segundos, con su devolución
  Y "Pedir otra grúa" abre una solicitud nueva

Escenario: devolución pedida un festivo
  Dado un caso abierto el viernes 25 de diciembre de 2026
  Entonces la fecha máxima es el miércoles 30 de diciembre
```
