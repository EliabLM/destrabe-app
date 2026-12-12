# ADR-029: los avisos al cliente van solo al log durante la demo

**Fecha:** 6 de julio de 2026 (cambio-004)
**Estado:** Aceptado
**Aplica a:** `backend/src/lib/notifications.ts` y quien llame a `notifyClient`

## Contexto

El cliente debería enterarse cuando llega una cotización o vence su servicio. Instalar Firebase era demasiado para la demo, donde la app consulta los cambios cada cierto tiempo.

## Decisión

`notifyClient` escribe un evento en el log y no envía nada. Quien avisa usa siempre esa función, así el envío real se agrega en un solo lugar.

## Consecuencias

- El cliente no recibe avisos con la app cerrada. Las notificaciones push se evalúan para el MVP en #27.
- El evento lleva `clientProfileId` en el campo `userId`. El envío real deberá buscar el usuario a partir del perfil.
