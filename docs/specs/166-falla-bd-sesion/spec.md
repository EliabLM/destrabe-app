# Spec — 166: una falla de la base no cierra la sesión

## Qué falla

`requireAuth` responde 401 ante cualquier excepción de `getSession` y no la registra. La app cierra la sesión con un 401, así que una caída corta de Postgres saca a quien la esté usando y le pide otro código por SMS.

## Comportamiento esperado

- **REQ-166-01:** sin sesión, o con un token que no vale, la respuesta es 401 `UNAUTHORIZED`. Incluye el 401 que lanza Better Auth cuando la sesión se borra mientras la renueva.
- **REQ-166-02:** si falla la lectura de la sesión, la respuesta es 500 `INTERNAL_ERROR` con `requestId`, y el error queda en el log con su causa (ADR-019).
- **REQ-166-03:** con ese 5xx la app conserva la sesión.

## Escenarios

| Dado                                | Cuando                  | Entonces                                                                 |
| ----------------------------------- | ----------------------- | ------------------------------------------------------------------------ |
| Sin token                           | Pide una ruta protegida | 401 `UNAUTHORIZED`                                                       |
| Token inventado, vencido o revocado | Pide una ruta protegida | 401 `UNAUTHORIZED`                                                       |
| Sesión válida y la base falla       | Pide una ruta protegida | 500 con `requestId`, línea de error en el log y la app conserva el token |
| Sesión válida y la base falla       | Abre la app (`/api/me`) | La app queda en «Sin conexión» con el token                              |

La app ya conserva la sesión con un 5xx (`app/src/lib/api.ts` solo la cierra con 401 y `authStore.hydrate` deja `sessionError: 'unreachable'`), así que el cambio es solo del backend.
