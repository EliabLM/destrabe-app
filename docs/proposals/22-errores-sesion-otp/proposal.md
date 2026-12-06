# Propuesta — 22: errores en español, cerrar sesión, reenvío de OTP y sesión sin red

**Issue:** #22 (DCC-15) · **Rama:** `feature/22-errores-sesion-otp` · **Depende de:** #12, #18 · **Hallazgos:** DES-A18, DES-A19

## Por qué

- Las pantallas muestran `err.message` de Axios ("Request failed with status code 409") en vez del `{ error, code }` del backend.
- `hydrate` borra la sesión ante cualquier fallo, incluso sin red: abrir la app sin señal te saca de la cuenta.
- No hay botón para cerrar sesión (confirmado en la prueba del 18-nov, PR #36).
- `CodeScreen` no permite reenviar el OTP.
- Un usuario ADMIN acaba en la pantalla de login, sin explicación.

## Qué cambia (solo app)

- `toUserMessage(err)`: traduce `code` (y red / estado HTTP) a un mensaje en español, incluidos los del OTP (`INVALID_PHONE_NUMBER`, `TOO_MANY_OTP_REQUESTS`, `SMS_DAILY_CAP_REACHED`, `SMS_TEMPORARILY_UNAVAILABLE`, `OTP_LOGIN_RESTRICTED`). Sustituye a `apiErrorMessage` y `quoteErrorMessage`; lo usan todas las pantallas.
- `hydrate` borra la sesión solo ante 401; ante otro fallo conserva el token y la app muestra "Sin conexión" con "Reintentar".
- Botón "Cerrar sesión" en la pantalla Cuenta (cliente y operador).
- `CodeScreen`: "Reenviar código" con cuenta atrás de 60 s.
- ADMIN: pantalla "Usa el panel de administración" con "Cerrar sesión".

## Alternativas descartadas

- Traducir en el backend: el contrato `{ error, code }` se mantiene; la app decide el texto.
- Reintento automático al volver la red: fuera de alcance, el botón basta.

## Fuera de alcance

Rediseño visual y otros idiomas. Sin cambios de backend ni migración.

## Rollback

Revertir el PR.
