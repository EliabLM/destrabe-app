# ADR-031: la app solo borra la sesión si el servidor la rechaza

**Fecha:** 6 de diciembre de 2026 (#22; #132, #138 y #173 la amplían)
**Estado:** Aceptado
**Aplica a:** `app/src/stores/authStore.ts`, `app/src/stores/featuresStore.ts`, `app/src/lib/api.ts`, `app/src/screens/OfflineScreen.tsx`, `app/src/screens/auth/CodeScreen.tsx`, `app/src/screens/onboarding/RolePickerScreen.tsx` y `app/src/screens/onboarding/OperatorProfileScreen.tsx`

## Contexto

Antes, abrir la app sin red cerraba la sesión. Para volver a entrar hacía falta otro código por SMS, que cuesta dinero y tampoco llega sin señal.

## Decisión

- **Al abrir, la app valida el token guardado con `GET /api/me`.** Sin respuesta o con un 5xx conserva la sesión y muestra "Sin conexión". Con cualquier otro estado la borra del teléfono.
- **"Sin conexión" se recupera sola.** Reintenta cada 5 segundos y al volver a la app, un intento a la vez. `sessionError` no se limpia al empezar un intento, para no saltar a la pantalla de carga.
- **Una respuesta vieja no toca la sesión actual.** `hydrate` y los feature flags descartan la respuesta si entretanto se cerró la sesión o entró otra persona. Un 401 solo cierra la sesión si la petición llevaba el token actual.
- **Al ingresar, el token se valida antes de guardarlo.** Guardarlo cambia de pantalla, y si la validación falla después se pierde el aviso.
- **Sin respuesta del servidor, no se supone que falta el perfil de operador.** Si la consulta de "Tu rol" falla, la pantalla deja reintentar y no ofrece el formulario. Si el alta responde `PROFILE_ALREADY_EXISTS`, el operador entra con el perfil guardado y lo que acaba de escribir se descarta.
- **Cerrar sesión siempre funciona.** Si el servidor no responde, la sesión se borra solo del teléfono.

## Consecuencias

- Al cerrar sesión sin red, el token sigue activo en el servidor hasta que venza.
- Un 401 falso cierra la sesión. Por eso el backend responde 5xx, y no 401, cuando no puede leer la sesión ([ADR-003](./ADR-003-better-auth.md)).
- Un cliente entra sin tener perfil: el backend lo crea con su primer servicio. Un operador sí necesita el suyo.

## Alternativa descartada

Detectar la red con NetInfo: agrega un módulo nativo, y lo que importa es que responda el servidor.
