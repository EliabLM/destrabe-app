# Spec — 172: confirmar la aceptación aunque no se pueda abrir el pago

**Issue:** #172 · **Tipo:** fix

## Qué falla

Tras aceptar una cotización, el detalle lee el servicio para abrir Pago. Si esa lectura falla, el cliente no recibe ningún aviso y, con la red caída, sigue viendo el botón Aceptar. Al tocarlo de nuevo con red lee "Ya no disponible", aunque su aceptación quedó.

## Comportamiento esperado

- La pantalla dice que la cotización quedó aceptada y que falta el pago.
- No ofrece aceptar otra vez ni cancelar la solicitud.
- Cuando vuelve la red, la consulta periódica trae el pago y aparece el botón para ir a pagar.

## Escenarios

```gherkin
Escenario: falla la lectura después de aceptar
  Dado un cliente en el detalle con cotizaciones
  Cuando acepta una, el servidor responde bien y la lectura siguiente falla
  Entonces la pantalla dice que la cotización quedó aceptada
  Y no ofrece Aceptar ni Cancelar solicitud

Escenario: vuelve la red
  Dado el escenario anterior
  Cuando llega la siguiente consulta y responde
  Entonces el cliente puede ir a pagar
```
