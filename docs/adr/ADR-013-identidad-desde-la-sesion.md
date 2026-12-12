# ADR-013: la identidad sale de la sesión, nunca de la consulta

**Fecha:** 15 de noviembre de 2026 (DES-02a; #17 la repite)
**Estado:** Aceptado
**Aplica a:** `GET /services`, `GET /api/operator/services` y toda lista de datos propios

## Contexto

Una lista que acepta `userId` o `clientProfileId` en la consulta invita a pedir los datos de otra persona.

## Decisión

El usuario se toma solo de la sesión. Los esquemas de consulta son estrictos (`.strict()`): un parámetro que no esté en la lista responde 400, en vez de ignorarse.

## Consecuencias

- El cursor solo indica una posición. Aunque alguien lo altere, el filtro por el usuario de la sesión se mantiene.
- Agregar un filtro nuevo exige declararlo en el esquema.
