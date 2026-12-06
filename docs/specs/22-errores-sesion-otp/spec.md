# Spec — 22: errores en español, cerrar sesión, reenvío de OTP y sesión sin red

**Basado en:** `docs/proposals/22-errores-sesion-otp/proposal.md` · **Capabilities:** `app-errors`, `app-session` (nuevas)

## REQ-ES-001: `toUserMessage(err)`

Devuelve siempre un texto en español, nunca el `message` de Axios.

- Con `response.data.code` conocido, el texto de ese código (tabla en el diseño).
- Sin `response` en un error de Axios (red, tiempo agotado): "Sin conexión. Revisa tu internet e inténtalo de nuevo."
- Con código desconocido: por estado HTTP (401, 403, 404, 429, 5xx); si tampoco aplica, el `fallback` recibido o "Ocurrió un error. Inténtalo de nuevo."

```gherkin
Escenario: código del OTP
  Dado un 403 con code OTP_LOGIN_RESTRICTED
  Entonces el mensaje es "Por ahora el ingreso está limitado a cuentas de prueba."
Escenario: código desconocido con 409
  Entonces el mensaje no contiene "status code" ni el texto de Axios
Escenario: sin red
  Dado un error de Axios sin response
  Entonces el mensaje empieza por "Sin conexión"
```

## REQ-ES-002: la sesión se conserva solo sin red o con 5xx

`authStore.hydrate`: con 401 de `/api/me` borra token y estado, igual que cualquier 4xx (p. ej. 404). Con red caída o 5xx conserva el token, deja `user` en `null` y marca `sessionError: 'unreachable'`. Reintentar vuelve a llamar a `hydrate`.

```gherkin
Escenario: sin red al abrir
  Dado un token guardado y /api/me sin respuesta
  Cuando hydrate termina
  Entonces el token sigue guardado y sessionError es "unreachable"
Escenario: 401
  Entonces el token se borra y sessionError es null
```

## REQ-ES-003: cerrar sesión

Cuenta (cliente y operador) y la pantalla Sin conexión muestran "Cerrar sesión", que ejecuta `authStore.logout()`: revoca en el servidor y limpia lo local sin lanzar error si la revocación falla (p. ej. sin red).

## REQ-ES-004: reenviar el código

`CodeScreen` muestra "Reenviar código (Ns)" desactivado durante 60 s; al llegar a 0 se activa y reenvía con `otpSend`, y reinicia la cuenta. `resendSecondsLeft(sentAt, now)` devuelve los segundos que faltan (0 mínimo, 60 máximo).

## REQ-ES-005: ADMIN

Un usuario con rol ADMIN ve "Usa el panel de administración" y "Cerrar sesión", no el login ni el onboarding.

## REQ-ES-006: ninguna pantalla muestra `err.message`

Prueba estática: ningún archivo de `app/src/screens` lee `.message` de un error ni `response.data.message`.
