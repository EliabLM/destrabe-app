# 21 — Diseño: privacidad, términos y borrado de cuenta

- **`shared/src/legal.ts`:** `TERMS_VERSION` (`2026-12-06`), `LEGAL_DOCS` (`privacidad`, `terminos`) y la ruta pública de cada uno. Lo usan backend y app.
- **`docs/legal/*.md`:** fuente única de los textos. El Dockerfile copia `docs/legal` a la imagen de ejecución.
- **`backend/src/lib/legal.ts`:** lee el markdown y lo convierte a HTML mínimo (títulos, listas, párrafos, negritas), escapando todo. **`routes/legal.routes.ts`** monta `GET /legal/:doc`, fuera de `/api` y sin `requireAuth`. Helmet ya pone las cabeceras.
- **Migración Prisma:** `User.termsVersion String?`, `termsAcceptedAt DateTime?`, `deletedAt DateTime?`.
- **Aceptación en el registro (`lib/auth.ts`):** hook `before` de `/phone-number/verify`: si no hay usuario con ese teléfono y `body.acceptedTermsVersion !== TERMS_VERSION` → `APIError` 400 `TERMS_NOT_ACCEPTED` (antes de que Better Auth consuma el OTP). Hook `after`: con la versión vigente en el cuerpo, escribe `termsVersion` y `termsAcceptedAt` en el usuario del teléfono. Verificar antes del `signUp` evita cuentas sin aceptación. El campo del cuerpo es `acceptedTermsVersion` porque Better Auth rechaza (`FIELD_NOT_ALLOWED`) un campo que coincide con una columna del usuario como `termsVersion`.
- **Borrado (`services/accountDeletion.ts`, `DELETE /api/me`):** una transacción: 409 si hay servicio ACTIVE; cancela PENDING/QUOTED del cliente; anonimiza `User` y `OperatorProfile`; borra `Session`, `Account`, `Verification` del teléfono y `OperatorInvitation` del usuario. Responde 204.
- **App:** `lib/legal.ts` (URL de los textos, `canRequestOtp(accepted)`), `otpVerify` con `acceptedTermsVersion`; `PhoneScreen` con casilla y enlaces; `AccountScreen` (textos + eliminar con `Alert` de confirmación) y botón "Cuenta" en `ClientStack` y `OperatorStack`; `apiMe.deleteAccount()` y `authStore.clearLocalSession()`.
- **Sin flags nuevos.**
