# Spec — 238: pantallas del cliente para pagar la reserva

**Basado en:** `docs/proposals/238-pagar-reserva-cliente/proposal.md` · **Capability:** `payment-lifecycle` y `app-cliente` (modificadas)

## REQ-RC-001: datos que agrega el backend

- `GET /services/:id/quotes`, para el cliente dueño, trae `commission` y `operatorAmount` en cada cotización, con la misma función que fija el pago al aceptar. El operador no los recibe en esa ruta.
- `GET /services` trae `paymentDueAt` en cada servicio: la hora límite si está por confirmar, `null` en los demás estados.
- `GET /services/:id`, para el cliente dueño, trae `refund`: `null`, o `{ amount, late }` si hay cobros en pesos por devolver. `amount` los suma. `late` es verdadero si todos llegaron después de la hora límite. El operador no lo recibe.

## REQ-RC-002: antes de aceptar

- Cada cotización muestra precio, "Reserva" y "Le paga al operador". Un aviso dice que la reserva la recibe Destrabe y que ya está en el precio.
- "Aceptar" abre una confirmación con el desglose y el plazo de 10 minutos. "Volver" no envía nada.

## REQ-RC-003: pagar la reserva

- La cuenta regresiva sale de `payment.dueAt` y de la hora del servidor. Al volver a la app muestra el tiempo real que queda, no el que había al salir.
- Con menos de 2 minutos se ve en ámbar y dice qué pasa si vence.
- "Pagar reserva" abre Wompi. Mientras abre, no se puede repetir ni cancelar.
- Al volver muestra "Verificando el pago…" y permite abrir Wompi otra vez.
- Si no se pudo abrir, lo dice y deja reintentar.
- Si se rechaza, lo dice y "Reintentar el pago" abre otro intento.
- "Cancelar solicitud, sin costo" pide confirmación.
- Con el pago simulado, los botones simulan el resultado y un aviso dice que no se cobra dinero.

## REQ-RC-004: cómo termina

| Lo que responde el backend                          | Lo que ve el cliente                                    |
| --------------------------------------------------- | ------------------------------------------------------- |
| Pago confirmado                                     | El detalle con los datos del operador                   |
| Solicitud abierta otra vez, pasada la hora límite   | "Se venció el plazo para pagar"                         |
| Solicitud abierta otra vez, antes de la hora límite | "El operador se retiró"                                 |
| Sigue por confirmar, pasada la hora límite          | "Se cumplió el plazo", sin botón de pago, y se consulta |
| Cancelado                                           | "Este servicio fue cancelado"                           |

- Las dos salidas de solicitud abierta dicen que vuelve a recibir cotizaciones y llevan a verlas.
- "No se le cobró nada" solo se dice si la persona no alcanzó a abrir Wompi en esa pantalla. Si lo abrió, se le dice que un pago que llegue tarde queda para devolución.

## REQ-RC-005: detalle del servicio

- Activo y pagado: nombre, teléfono, vehículo, placa, tiempo de llegada, "Llamar" y cuánto le paga al operador.
- Si el nombre del operador es su teléfono (ADR-021), se muestra "Operador de grúa".
- Una solicitud abierta con un pago anterior sin confirmar dice que volvió a recibir cotizaciones.
- Un cobro por devolver se avisa con su valor.

## REQ-RC-006: Mis servicios

Un servicio por confirmar muestra "Pague la reserva: quedan m:ss" y al tocarlo abre "Pagar la reserva".

```gherkin
Escenario: volver a la app con el plazo corriendo
  Dado un servicio por confirmar con 9 minutos por delante
  Cuando la persona vuelve a la app 6 minutos después
  Entonces la cuenta muestra 3:00

Escenario: el plazo vence con la pantalla abierta
  Dado un servicio por confirmar
  Cuando pasa la hora límite y el backend libera al operador
  Entonces ve "Se venció el plazo para pagar"
  Y "Ver cotizaciones" abre el detalle

Escenario: pago tardío
  Dada una solicitud que volvió a recibir cotizaciones
  Cuando llega aprobado un pago de $9.500
  Entonces el detalle dice que llegó después del plazo y quedó para devolución
```
