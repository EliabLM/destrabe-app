# Spec — 186: no afirmar el estado del operador antes de saberlo

**Issue:** #186 · **Tipo:** fix

## Qué falla

En la pestaña Disponible, mientras la app consulta el estado, o si la consulta falla, la tarjeta dice "No disponible" y "No puede cotizar mientras esté así". El operador puede estar disponible en el servidor y creer que no lo está.

## Comportamiento esperado

- Mientras consulta, la tarjeta dice "Consultando su estado" y "Todavía no sabemos si está disponible.", con un indicador en el lugar del interruptor.
- Si la consulta falla, la tarjeta dice "Estado sin confirmar" con el mismo texto de ayuda, y se ve el aviso actual con "Reintentar".
- El interruptor aparece cuando el servidor responde: apagado o encendido también afirma un estado.
- Marcar un punto en el mapa antes de la respuesta no envía nada, como hasta ahora.

## Escenarios

```gherkin
Escenario: consulta sin responder
  Dado un operador que abre la pestaña Disponible
  Cuando GET /api/me no ha respondido
  Entonces no ve "Disponible" ni "No disponible" ni un interruptor
  Y ve "Todavía no sabemos si está disponible."

Escenario: la consulta falla
  Cuando GET /api/me no responde o responde con error
  Entonces ve "No pudimos consultar su disponibilidad." y "Reintentar"
  Y no ve un estado ni un interruptor

Escenario: reintento
  Dado el escenario anterior
  Cuando reintenta y el servidor responde disponible
  Entonces ve "Disponible" y el interruptor encendido
```
