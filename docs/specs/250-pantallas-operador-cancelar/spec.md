# Spec — 250: pantallas del operador para cancelar y ver cancelaciones

**Basado en:** `docs/proposals/250-pantallas-operador-cancelar/proposal.md` · **Capability:** `operator-active-service` (modificada; amplía REQ-EO-002, 003 y 005 de #239)

## REQ-OC-001: datos del cliente tras la cancelación

- Con el servicio `CANCELLED`, el operador asignado recibe en `GET /services/:id` y en `GET /api/operator/services` la vista aproximada, aunque el pago esté confirmado o devuelto. Sin nombre, teléfono, direcciones, foto ni coordenadas exactas.
- La respuesta de `POST /services/:id/cancel` al operador sigue la misma regla.
- El detalle trae además `cancelledAt`, `cancelledBy` y `noShowReport`. Si hubo reporte, este lleva la fecha (`createdAt`), los minutos que se contaron (`arrivalMinutes`, `null` si la cotización no los traía) y la hora desde la que se podía reportar (`reportableFrom`).
- Un servicio activo o completado con la reserva pagada no cambia.

## REQ-OC-002: Activo se actualiza sola

- Consulta `GET /services/:id` cada 5 segundos con el servicio por confirmar o activo y la pestaña a la vista. Al volver a la pestaña consulta de inmediato.
- Si falla, los datos se quedan y un aviso dice que se intenta otra vez.
- No consulta mientras se cancela, se completa o se retira. Una respuesta que salió antes se descarta.

## REQ-OC-003: cancelar

- Con la reserva pagada aparece "No puedo ir: cancelar". Pide confirmación y dice que al cliente se le devuelve la reserva completa y que el operador deja de ver sus datos.
- Al confirmar envía `POST /services/:id/cancel` con `expectedRefund: FULL`, una sola vez. Mientras tanto no se puede completar.
- Al terminar dice "Canceló el servicio".
- Si falla, avisa y el servicio sigue en pantalla. Si la cancelación llegó pero la respuesta no, la siguiente consulta muestra "Canceló el servicio".

## REQ-OC-004: desenlaces de un servicio pagado

| El servidor responde                 | El operador ve                           |
| ------------------------------------ | ---------------------------------------- |
| `CANCELLED` con reporte              | "El cliente reportó que usted no llegó"  |
| `CANCELLED`, `cancelledBy: OPERATOR` | "Canceló el servicio"                    |
| `CANCELLED`, `cancelledBy: CLIENT`   | "El cliente canceló: no siga el viaje"   |
| `CANCELLED`, sin `cancelledBy`       | "El cliente canceló la solicitud" (#239) |
| `COMPLETED`                          | "Servicio completado"                    |

- Todos los cancelados llevan a Servicios cercanos y ninguno muestra datos del cliente.
- Si la app estaba cerrada cuando el cliente canceló o reportó, Activo lo dice al abrir, durante 24 horas y hasta que el operador toque "Ver servicios cercanos". Un servicio activo o por confirmar tiene prioridad.

## REQ-OC-005: reporte y contacto

- El motivo dice los minutos que indicó, los 15 de margen y la hora desde la que se podía reportar.
- "Escribir a Destrabe" abre WhatsApp con un mensaje que lleva la referencia del servicio. El número sale de `EXPO_PUBLIC_SUPPORT_WHATSAPP`, con código de país.
- Sin número, o si no es válido, no aparecen ni el botón ni la invitación a escribir.

## REQ-OC-006: minutos de llegada al cotizar

- El campo sugiere "Ej.: 25". Si el operador lo deja vacío, dice "Indique en cuánto llega. Con ese tiempo, más 15 minutos, el cliente puede reportar si no llegó."

## Escenarios

```gherkin
Escenario: el cliente cancela mientras el operador va en camino
  Dado un operador en Activo con un servicio pagado
  Cuando el cliente cancela y pasan 5 segundos
  Entonces ve "El cliente canceló: no siga el viaje"
  Y no ve el nombre, el teléfono ni la ubicación del cliente

Escenario: el operador no puede ir
  Dado un operador en Activo con un servicio pagado
  Cuando toca "No puedo ir: cancelar" y confirma
  Entonces ve "Canceló el servicio"

Escenario: reportado con la app cerrada
  Dado un operador al que reportaron hace una hora
  Cuando abre la app y entra a Activo
  Entonces ve el motivo y "Escribir a Destrabe"
```
