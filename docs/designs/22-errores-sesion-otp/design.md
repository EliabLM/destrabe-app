# Design — 22: errores en español, cerrar sesión, reenvío de OTP y sesión sin red

**Spec:** `docs/specs/22-errores-sesion-otp/spec.md`. Solo `app/`; las pruebas viven en `backend/__tests__/*.mobile.test.ts` (patrón existente).

## D1 — `app/src/lib/userMessage.ts`

Función pura, sin importar Axios (detecta `isAxiosError` por propiedad). Orden: red → `code` → estado → fallback. Tabla de códigos: `INVALID_PHONE_NUMBER` (solo móviles colombianos), `TOO_MANY_OTP_REQUESTS`, `SMS_DAILY_CAP_REACHED`, `SMS_TEMPORARILY_UNAVAILABLE`, `OTP_LOGIN_RESTRICTED`, `INVALID_OTP`, `OTP_EXPIRED`, `TOO_MANY_ATTEMPTS`, `TERMS_NOT_ACCEPTED`, `RATE_LIMITED`, `VALIDATION_ERROR`, `INVALID_TRANSITION`, `INVALID_INVITATION`, `PROFILE_ALREADY_EXISTS`, `OPERATOR_PROFILE_REQUIRED`, `OPERATOR_NOT_AVAILABLE`, `ALREADY_ACCEPTED`, `QUOTE_CHANGED`, `SERVICE_EXPIRED`, `NOT_FOUND`, `FORBIDDEN`, `UNAUTHORIZED`, `INTERNAL_ERROR`. `apiErrorMessage` pasa a delegar en `toUserMessage`; `quoteErrorMessage` se conserva (devuelve `null` si no aplica) y las pantallas usan `toUserMessage` como último recurso.

## D2 — Sesión

`authStore` añade `sessionError: 'unreachable' | null`. `hydrate` lo limpia al empezar; en el `catch` conserva la sesión si no hay respuesta o es 5xx y la borra con cualquier otro estado. `RootStack`: token sin usuario y con `sessionError` → `OfflineScreen` ("Sin conexión", "Reintentar" → `hydrate`).

## D3 — Cuenta y ADMIN

`AccountScreen` añade el botón. `AdminScreen` (nueva) se muestra en `RootStack` para `role === 'ADMIN'` antes de la comprobación de perfil.

## D4 — Reenvío

`resendSecondsLeft(sentAt, now, cooldown = 60)` en `app/src/lib/otpResend.ts`; `CodeScreen` guarda `sentAt` y refresca cada segundo con `setInterval`.
