# ADR-010: coordenadas dentro de un rectángulo de Colombia

**Fecha:** 16 de noviembre de 2026 (#54)
**Estado:** Aceptado
**Aplica a:** `shared/src/schemas/inputBounds.schema.ts` y todo esquema que reciba coordenadas

## Contexto

Destrabe solo opera en Colombia, pero el backend aceptaba servicios en cualquier punto del mundo.

## Decisión

Las coordenadas que entran se validan contra un rectángulo aproximado de Colombia, que incluye San Andrés y Providencia. Fuera de él se responde 400 con "Por ahora Destrabe solo funciona en Colombia".

## Consecuencias

- El rectángulo toca zonas de países vecinos. Se acepta para el MVP.
- No hay `CHECK` en la base de datos, porque existen filas anteriores con coordenadas de otros países.
- Las respuestas no validan el rectángulo, para poder mostrar esas filas.

## Alternativa descartada

El polígono exacto de la frontera: más datos y más cálculo para un caso que hoy no ocurre.
