# ADR-028: el operador entra con una invitación de un solo uso

**Fecha:** 15 de noviembre de 2026 (DES-02b)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/operatorInvitation.ts` y `backend/src/routes/invitations.routes.ts`

## Contexto

Elegir el rol de operador en la app dejaba que cualquiera se lo diera.

## Decisión

Un administrador emite una invitación para un teléfono exacto, y esa persona la canjea con su sesión de cliente.

- **El token sale una sola vez**, en la respuesta que lo crea, que no se guarda en caché. La base de datos solo tiene su SHA-256. Esa respuesta lleva solo el token y su vencimiento (`expiresAt`), nunca el resumen, el teléfono ni otros datos de la invitación.
- **La sesión y el rol se vuelven a leer dentro de la transacción**, porque pudieron cambiar desde que entró la petición.
- **La fila del usuario se bloquea** (`FOR UPDATE`). Así los intentos, el límite, la auditoría y el cambio de rol van uno tras otro.
- **Si el cambio de rol falla, se lanza un error** para revertir el consumo. Devolver un resultado de error gastaría la invitación sin dar el rol.

## Consecuencias

- Una invitación vencida, usada o de otro teléfono recibe la misma respuesta, para no dar pistas.
- Un token perdido no se recupera: hay que emitir otro.
