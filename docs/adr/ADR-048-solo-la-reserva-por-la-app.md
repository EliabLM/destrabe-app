# ADR-048: por la app se paga solo la reserva, con Wompi

**Fecha:** 25 de diciembre de 2026 (#227)
**Estado:** Aceptado, pendiente de implementar en #227. Reemplaza al ADR-006
**Aplica a:** la aceptación de cotizaciones, los pagos, la pasarela y los datos que ve el operador

## Contexto

El ADR-006 eligió Mercado Pago para repartir el pago entre Destrabe y el operador. Su documentación para Colombia dice que esa división solo admite dinero en cuenta de Mercado Pago, y cada operador tendría que vincular la suya. Sin división, Destrabe recibiría el pago completo y manejaría dinero de terceros.

Los clientes de Colombia usan mucho Nequi, que no aparece entre los medios de Checkout Pro.

## Decisión

- El cliente paga por la app solo la reserva, que es la comisión de Destrabe. El resto se lo paga directo al operador.
- La reserva confirma el servicio. Antes de pagarla, el operador no ve los datos del cliente.
- La pasarela es Wompi, detrás de la interfaz que ya existe.
- Destrabe asume el costo de la pasarela.

## Consecuencias

- Destrabe no recibe ni transfiere dinero del operador.
- La app no garantiza que el cliente le pague al operador, y el cliente no puede pagar todo con tarjeta.
- El costo fijo por transacción pesa más en un cobro pequeño. Por eso la cotización mínima sube a $50.000.
- Wompi solo documenta la anulación por API para tarjetas. Las devoluciones se hacen a mano (#228).
- Al implementar #227 hay que actualizar los ADR-021, ADR-023 y ADR-034.

## Alternativas descartadas

- Cobrar todo y transferirle al operador: suma el costo del envío y obliga a manejar dinero de terceros.
- Mercado Pago con división automática, por las restricciones del contexto.
- Bold: admite Nequi, y queda como alternativa si no se puede usar Wompi.
