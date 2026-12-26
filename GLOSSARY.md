# Destrabe

App que conecta a personas que necesitan una grúa con operadores cercanos. Estos son los términos del servicio y de su cobro.

## Personas

**Cliente**:
Persona que pide la grúa y paga el servicio.
_Avoid_: Usuario, comprador

**Operador**:
Persona que presta el servicio con su grúa. Entra a la app por invitación.
_Avoid_: Conductor, proveedor, vendedor

## Servicio

**Solicitud**:
Pedido de grúa de un cliente que todavía recibe cotizaciones.
_Avoid_: Orden, pedido

**Cotización**:
Precio completo que un operador ofrece por una solicitud.
_Avoid_: Oferta, puja

**Servicio por confirmar**:
Servicio con una cotización aceptada y la reserva sin pagar. El operador todavía no sale ni ve los datos del cliente.
_Avoid_: Servicio reservado, servicio activo

**Hora límite**:
Momento en que vence el plazo para pagar la reserva: 10 minutos después de aceptar. Si pasa sin pago, el operador queda libre y la solicitud vuelve a recibir cotizaciones.
_Avoid_: Vencimiento (es el de la solicitud), expiración del pago

**Servicio activo**:
Servicio con la reserva pagada, que el operador va a atender o está atendiendo.

## Dinero

**Reserva**:
Parte del precio que el cliente paga por la app para confirmar la grúa. La recibe Destrabe y no es un cobro adicional.
_Avoid_: Anticipo, recargo, tarifa de servicio

**Comisión**:
El mismo valor de la reserva, visto por el operador: lo que Destrabe cobra por el servicio.
_Avoid_: Retención

**Pago directo**:
Resto del precio, que el cliente le entrega al operador por fuera de la app.
_Avoid_: Transferencia al operador, saldo

**Intento de pago**:
Cada vez que el cliente trata de pagar una reserva. Una reserva puede tener varios intentos.
_Avoid_: Transacción

**Devolución**:
Entrega al cliente del dinero de una reserva o de un pago tardío o doble.
_Avoid_: Reembolso, reversión

**Caso de devolución**:
Registro de una devolución que se debe: valor, motivo, estado (pendiente o hecha) y fechas. El administrador la hace por fuera de la app y la marca como hecha.
_Avoid_: Ticket, reclamo

**Reporte de no llegada**:
Aviso del cliente de que el operador no llegó, pasado el tiempo estimado más 15 minutos. Cancela el servicio y abre un caso de devolución por la reserva completa.
_Avoid_: Queja, denuncia
