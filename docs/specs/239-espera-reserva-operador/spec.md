# Spec — 239: pantallas del operador mientras espera la reserva

**Basado en:** `docs/proposals/239-espera-reserva-operador/proposal.md` · **Capability:** `operator-active-service` (modificada; cambia REQ-OPV-005 y REQ-OPV-006 de #137)

## REQ-EO-001: Activo por confirmar

- Dice "Todavía no salga." y que el cliente está pagando la reserva.
- Muestra cuánto falta para `payment.dueAt`, la hora en que vence, el tipo, la descripción, la ubicación aproximada y los importes.
- La distancia sale del último punto guardado del operador. Si no hay punto, no se muestra.
- Con menos de 2 minutos la cuenta cambia de color y dice que el operador queda libre si no pagan.
- El tiempo que falta sale de la hora del servidor, no del reloj del teléfono.
- Al llegar a cero dice que se está revisando el pago. El desenlace lo decide el servidor.
- Si hay un servicio activo y otro por confirmar, se ve el activo.

## REQ-EO-002: se actualiza sola

- Consulta `GET /services/:id` cada 5 segundos solo con el servicio por confirmar y la pestaña a la vista.
- Al volver a la pestaña consulta de inmediato.
- Si falla, los datos se quedan y un aviso dice que se intenta otra vez en 5 segundos. Se quita cuando una consulta responde.

## REQ-EO-003: desenlaces

| El servidor responde                            | El operador ve                                             |
| ----------------------------------------------- | ---------------------------------------------------------- |
| Servicio activo                                 | "Pago confirmado. Ya puede salir." y los datos del cliente |
| `PENDING`, `QUOTED` o 404 (ya no está asignado) | "El cliente no pagó a tiempo"                              |
| `CANCELLED`                                     | "El cliente canceló la solicitud"                          |

Los dos últimos llevan a Servicios cercanos.

## REQ-EO-004: retirarse

- "Retirarme" pide confirmación. Al confirmar envía `POST /services/:id/withdraw`, una sola vez.
- Al terminar abre Cercanos con el aviso "Se retiró del servicio."
- Si el servidor responde 404 o 409, el servicio cambió: se consulta y se muestra lo que pasó.
- Si no hubo respuesta, se avisa y se puede intentar otra vez. Si después el servicio aparece liberado, se trata como un retiro.
- Una consulta que salió antes del retiro no cambia la pantalla.

## REQ-EO-005: pago confirmado

- Nombre, teléfono, ubicación exacta, tipo, destino si lo hay, descripción e importes.
- "Llamar" abre el teléfono. "Cómo llegar" abre la ruta en el mapa hasta el origen.
- "Marcar completado" sigue como estaba.

## REQ-EO-006: cotizar

- La hoja muestra "Comisión" y "Recibe del cliente" según `GET /quotes/estimate`. Sin importe, rayas y "Escriba el importe para ver lo que recibe."
- Menos del mínimo: "La cotización mínima es de $50.000." Más del máximo: "La cotización máxima es de $2.000.000." En los dos casos no se calcula ni se puede enviar.

## Escenarios

```gherkin
Escenario: se confirma el pago con la pestaña abierta
  Dado un operador en Activo con un servicio por confirmar
  Cuando el pago se confirma y pasan 5 segundos
  Entonces ve el nombre y el teléfono del cliente sin tocar nada

Escenario: vence el plazo
  Dado un operador en Activo con un servicio por confirmar
  Cuando el servidor lo libera
  Entonces ve "El cliente no pagó a tiempo" y la app deja de consultar

Escenario: el pago se confirma mientras se retira
  Dado un operador que confirma el retiro
  Cuando el servidor responde 409 porque ya pagaron
  Entonces ve el servicio activo con los datos del cliente
```
