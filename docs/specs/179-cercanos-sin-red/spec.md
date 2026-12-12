# Spec — 179: Servicios cercanos avisa cuando la red no responde

**Issue:** #179 · **Tipo:** fix

## Qué falla

Cercanos consulta cada 10 segundos y cada consulta vence a los 15. Cuando una vence, ya salió la siguiente y su error se descarta por viejo. Con una red que no responde, la pantalla se queda cargando y nunca muestra "Reintentar".

## Comportamiento esperado

- Solo hay una consulta en curso por punto. Si toca consultar y la anterior no ha terminado, no sale otra.
- Cuando la consulta vence, la pantalla avisa: sin lista, el estado de error con "Reintentar"; con lista, conserva los datos y muestra "No se actualizó la lista.".
- El aviso se mantiene mientras sigan los reintentos y se quita cuando uno responde.
- Al cambiar de punto se consulta enseguida y la respuesta del punto anterior se descarta.
- Al enviar una cotización la lista se vuelve a pedir. Si había una consulta en curso, se pide cuando esa termine.

## Escenarios

```gherkin
Escenario: la red no responde
  Dado un operador con un punto elegido
  Cuando cada consulta vence a los 15 segundos
  Entonces a los 15 segundos ve "No pudimos cargar los servicios" y "Reintentar"
  Y el aviso sigue ahí en los reintentos

Escenario: una sola consulta por punto
  Dado una consulta sin responder
  Cuando pasan 10 segundos o vuelve a elegir el mismo punto
  Entonces no sale otra consulta

Escenario: cambio de punto
  Dado una consulta del punto A sin responder
  Cuando elige el punto B y después llega la respuesta de A
  Entonces la pantalla muestra solo lo de B

Escenario: cotizar con una consulta en curso
  Dado una consulta periódica sin responder
  Cuando envía una cotización
  Entonces la lista se pide de nuevo cuando esa consulta termine
```
