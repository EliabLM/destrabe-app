# Spec — 73: prueba de apagado ordenado inestable en CI

**Issue:** #73 · **Tipo:** fix

## Qué falla

`shutdown.test.ts` › "waits for in-flight requests before disconnecting Prisma" falló una vez en CI con `fetch failed` / `read ECONNRESET`.

**Causa raíz.** La prueba lanza `fetch` y espera 10 ms «a que la petición llegue» antes de apagar. Un sleep no garantiza nada: si el event loop va tarde (runner de CI cargado), la conexión sigue en la cola de `accept` del kernel cuando `server.close()` cierra el socket de escucha, y el kernel la resetea (`ECONNRESET`). Se reproduce a voluntad cambiando el sleep por `setImmediate`: falla 6 de 6 corridas.

El apagado en sí es correcto: una conexión aún no aceptada cuando llega la señal no es una petición en curso, y ningún servidor Node puede servirla tras cerrar el socket de escucha.

## REQ-SD-001: la prueba espera a que la petición esté en curso

La prueba solo apaga cuando el manejador confirma que recibió la petición, y el manejador responde cuando la prueba lo libera (sin temporizadores).

```gherkin
Escenario: petición en curso
  Dado una petición que el servidor ya recibió y no ha respondido
  Cuando llega SIGTERM
  Entonces la petición termina con éxito, después se desconecta Prisma y se sale con 0
Escenario: determinismo
  Entonces la prueba pasa 50 veces seguidas sin sleeps ni reintentos
```
