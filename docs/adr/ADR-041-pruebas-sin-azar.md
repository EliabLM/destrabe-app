# ADR-041: el resultado de una prueba no depende del azar ni del reloj

**Fecha:** 6 de diciembre de 2026 (#23, #30, #73; #143 la amplía)
**Estado:** Aceptado
**Aplica a:** `backend/__tests__/`

## Contexto

Varias pruebas fallaban en el CI solo a veces: por el orden de dos peticiones, por una espera fija, por el reloj o por un valor al azar.

## Decisión

- **Una prueba de concurrencia comprueba el invariante, no quién gana.** Las peticiones salen con `Promise.all` y Postgres decide el orden. Las carreras entre dos acciones distintas se repiten `ROUNDS` veces para que aparezcan los dos órdenes.
- **La carrera entre cancelar y aceptar admite dos 200.** Desde #231 el cliente puede cancelar un servicio por confirmar, así que si la aceptación gana, la cancelación posterior también es legal. La prueba comprueba que un servicio cancelado nunca queda con el pago abierto.
- **Para probar el apagado se espera a que el servidor tenga la petición.** Si se apaga antes, la conexión queda sin aceptar y se reinicia con `ECONNRESET`. Una espera fija no lo garantiza (#73).
- **Al fijar el reloj en una prueba con base, se simula solo `Date`.** `pg` y Prisma usan sus propios temporizadores.
- **Un identificador al azar se reemplaza por uno fijo.** El de la prueba de `X-Request-Id` contiene `bad`, como podría pasarle a un UUID real (#143).

## Consecuencias

- Se pueden usar fechas relativas a `Date.now()` con margen, y teléfonos al azar para no chocar entre sí, si el resultado esperado no cambia con ellos.
- Bajar `ROUNDS` puede esconder una carrera sin que ninguna prueba falle.
- Una prueba de concurrencia no debe exigir un ganador.
