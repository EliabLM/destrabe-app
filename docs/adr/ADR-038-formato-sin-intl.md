# ADR-038: fechas y pesos sin `Intl`

**Fecha:** 7 de diciembre de 2026 (#130)
**Estado:** Aceptado
**Aplica a:** `app/src/lib/format.ts`

## Contexto

La app corre en Hermes y las pruebas en Node. `Intl` puede dar un texto distinto en cada uno, y una prueba en verde no diría lo que ve la persona.

## Decisión

`format.ts` arma a mano los pesos (`$95.000`), las fechas (`Hoy · 3:42 p. m.`, `2-dic-2026`) y las distancias (`A 1,2 km`). Las pantallas lo usan para los pesos, fechas y distancias que calculan. La ayuda del importe en `QuoteSheet` está escrita a mano.

## Consecuencias

- No se usa `Intl` ni `toLocaleString` para mostrar datos.
- Solo sirve para Colombia. Otro país u otro idioma necesita otra solución.
- Las fechas van en la hora del teléfono.
