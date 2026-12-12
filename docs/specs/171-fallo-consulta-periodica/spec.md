# Spec — 171: avisar cuando falla una consulta periódica

**Issue:** #171 · **Tipo:** fix

## Qué falla

`usePolling` atrapa el error de cada consulta y no hace nada con él. La pantalla que lo use no puede saber que está mostrando datos viejos.

## Comportamiento esperado

- El hook devuelve el fallo de la última consulta que terminó, o `null` si salió bien.
- Después de un fallo, las consultas siguientes salen igual.
- Mis servicios no cambia: su lista guarda su propio error, se recupera sola y el aviso no parpadea.

## Escenarios

```gherkin
Escenario: falla una consulta
  Dado una pantalla que consulta cada cierto tiempo
  Cuando una consulta falla
  Entonces la pantalla recibe el fallo

Escenario: la consulta siguiente sale bien
  Dado una consulta que falló
  Cuando llega el siguiente turno y la consulta responde
  Entonces el fallo se quita
```
