# ADR-030: los SMS usan la API REST de Plivo, sin su SDK

**Fecha:** 17 de noviembre de 2026 (#11)
**Estado:** Aceptado
**Aplica a:** `backend/src/lib/plivo.ts`

## Contexto

El SDK `plivo` trae `request`, una dependencia abandonada. El backend solo necesita enviar un mensaje.

## Decisión

`sendSms` llama a `POST /v1/Account/{auth_id}/Message/` con `fetch`, autenticación básica y un límite de 10 segundos.

## Consecuencias

- Agregar el SDK de nuevo trae otra vez `request`. Antes hay que revisar sus dependencias.
- Otra función de Plivo exige escribir su llamada.
