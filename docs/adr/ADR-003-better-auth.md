# ADR-003: Better Auth como solución de autenticación

**Fecha:** Junio 2026 (implementado Julio 2026 en `cambio-003-auth`)  
**Estado:** Aceptado  
**Migrado desde:** `docs/specs/cambio-003-auth/spec.md` / `docs/architecture/spec-tecnica-destrabe-app.md` §10

---

## Contexto

La app requiere autenticación por número de teléfono (OTP SMS). Se priorizó portabilidad
total de los datos de usuario y capacidad de migrar a infraestructura propia sin fricción.

Restricciones del Stack:

- Postgres 16 ya elegido (ADR implícita de data layer) y gestionado vía Prisma.
- Backend Express + TypeScript (ADR-002); no hay framework con abstracciones de auth.
- Mobile React Native (ADR-001) consume REST directa; no se admite SDK que compile a nativo.
- Presupuesto demo < 1 mes; no se admite SaaS con pricing por MAU.

Better Auth se evaluó como una librería TypeScript framework-agnostic que guarda las sesiones en
la base de datos, con un plugin `phoneNumber` para OTP y `prismaAdapter` para persistir en el
mismo Postgres del dominio.

## Decisión

Usar **Better Auth** con **Postgres propio** como store de usuarios, montado sobre el proceso
Express existente. Los detalles concretos surgidos en la fase de implementación
(`cambio-003-auth`, T1–T9) consolidan la decisión:

- **Librería:** `better-auth` 1.x con los plugins `phoneNumber` y `bearer`. `package.json` declara
  `^1.7.27` y `package-lock.json` fija la versión instalada. El cliente móvil consume la REST
  API expuesta por Better Auth; no se usa SDK RN.
- **Montaje en Express:** el handler de Better Auth se expone vía
  `toNodeHandler(auth.handler)` montado en `router.use('/api/auth', normalizeClientIp, authHandler)` ([ADR-015](./ADR-015-ip-del-cliente.md)). La
  `better-call` reconstruye la URL completa desde `req.baseUrl`/`req.originalUrl`/`req.url` al
  montarlo, así el basePath `/api/auth` del plugin sigue matcheando aunque `app.use(path, fn)`
  normalmente quite el prefijo. No hace falta `app.all('/api/auth/*', ...)`.
- **Persistencia:** `prismaAdapter` contra el Postgres existente. Modelos gestionados por
  Better Auth: `User`, `Session`, `Account`, `Verification` (schema generado por CLI).
- **Generación de capa identidad:** `better-auth ^1.6.23` NO incluye binario `auth` (clase
  `bin` ausente en el paquete). Se usa `npx @better-auth/cli@latest generate` para generar
  los modelos en `schema.prisma`.
- **Campo de teléfono:** el plugin `phoneNumber` exige la columna `phoneNumber` en `User`
  (en camelCase, no configurable). Renombrar a `phone` rompe el binding del plugin.
  El resto del código lo lee como `phone`: `requireAuth` lo normaliza en `req.user` y la app
  al guardar la sesión. Ese es el contrato de `AuthUser` en `@destrabe/shared`.
- **Registro solo por teléfono (`signUpOnVerification`):** obligatorio para alta de usuario
  único-OTP. Sin este callback, el `verify` de un teléfono nuevo lanza
  `FAILED_TO_UPDATE_USER` (500) porque el plugin intenta `findBy phoneNumber → null` y no
  crea el `User`. La configuración usada:
  ```ts
  signUpOnVerification: {
    getTempEmail: (phoneNumber) => `tmp+${phoneNumber}@destrabe.local`,
  }
  ```
  `getTempEmail` recibe el `phoneNumber` (string), no un `ctx`.
- **Callback `verifyOTP` omitido:** Better Auth verifica el código internamente contra la
  tabla `Verification` (valor persistido `${code}:${attempts}`). El design §3/§11 proponía un
  placeholder `verifyOTP: () => false`; eso BLOQUEARÍA toda verificación (todo `verify`
  retornaría false). Se omite el callback y se delega al verificador interno del plugin.
- **Roles de usuario:** `additionalFields.role` (tipo `UserRole`, default `CLIENT`) sobre el
  modelo `User`; los roles se enforcean vía middleware `requireRole` (T7) y exponen tipado
  compartido en `shared` (T8).
- **Campos que solo escribe el servidor:** `role`, `termsVersion`, `termsAcceptedAt` y
  `deletedAt` llevan `input: false`. Sin eso, cualquiera podría darse un rol al registrarse o
  en `update-user`. Un campo nuevo de este tipo debe llevarlo también.
- **Fallo al leer la sesión (#166):** `requireAuth` responde 401 solo si no hay sesión o si Better
  Auth la rechaza con un 401. Cualquier otro error de `getSession`, como una caída de Postgres, va a
  `errorHandler` y sale como 5xx (ADR-019). La app cierra la sesión local con un 401, así que
  convertir esos fallos en 401 obligaba a pedir otro código por SMS.
- **Correo temporal:** usa el dominio `.local` para no chocar con un registro por correo futuro.
- **Filas caducadas:** Better Auth no borra las de `Session` y `Verification`. Lo hace cada hora
  `backend/src/jobs/authCleanup.job.ts` (#25); sin él las tablas solo crecen.
- **OTP SMS en prod:** `Plivo` (ADR-008) por su API REST (ADR-030). Sin credenciales de
  Plivo y fuera de producción, `sendOtp` escribe el código en el log, sin llamada externa
  ([ADR-017](./ADR-017-codigos-de-demo-y-pruebas.md)).
- **Sesión:** un token opaco que apunta a una fila de `Session`, no un JWT. La app lo recibe en la
  cabecera `set-auth-token` y lo envía como `Authorization: Bearer` (plugin `bearer`). El backend
  también acepta la cookie `session_token`. `GET /get-session` responde `200` con body `null` (no
  `401`) cuando no hay sesión.

### Endpoints reales del plugin `phoneNumber` (mounteados bajo `/api/auth`)

| Método | Ruta                     | Body / Efecto                                                                         |
| ------ | ------------------------ | ------------------------------------------------------------------------------------- |
| POST   | `/phone-number/send-otp` | `{ phoneNumber }` → `{ message: "code sent" }`                                        |
| POST   | `/phone-number/verify`   | `{ phoneNumber, code }` → `{ status, token, user }` + `set-auth-token` y `Set-Cookie` |
| GET    | `/get-session`           | `{ session, user }` o `null`                                                          |
| POST   | `/sign-out`              | borra la sesión y la cookie (`Max-Age=0`)                                             |

> **Desviación de la spec:** la spec §7.1 usaba `/phone/send-otp` y `/phone/verify-otp`.
> El plugin real expone `/phone-number/*` y `/verify` (sin `-otp`). Documentado en T9.

## Consecuencias positivas

- Open source, sin pricing por MAU.
- Los datos de usuarios viven en el Postgres de la aplicación desde el día 1 — no hay
  migración futura (tabla `User`+`Session` coexisten con el dominio de negocio).
- Compatible con Express mediante un handler estándar (`toNodeHandler`); la integración se
  reduce a montar `authHandler` en `/api/auth`.
- Plugin de phone OTP disponible en el ecosistema; el flujo send → verify → cookie de sesión
  se valida de punta a punta (`db/auth.otp.flow.test.ts`).
- El cliente móvil usa el mismo token sin almacén de cookies.

- Roles y middleware interno (`requireAuth`, `requireRole`, T7) reutilizan la sesión de
  Better Auth sin capa de auth paralela.

## Consecuencias negativas

- No tiene SDK oficial de React Native: la app llama la REST API directamente. No necesita renovar
  tokens, porque la sesión se extiende en el servidor al usarla (por defecto, 7 días sin uso).
- Proyecto más joven que alternativas como SuperTokens; API del 1.x puede cambiar. Mitigado
  con `package-lock.json`.
- `better-auth` no incluye CLI binario; se requiere `@better-auth/cli` externa vía
  `npx @better-auth/cli@latest generate` para regenerar la capa de identidad. Paso extra en
  setup y onboarding.
- El plugin `phoneNumber` impone el nombre de columna `phoneNumber` (no configurable);
  renombrar a `phone` rompería el binding. Convención a respetar en futuros cambios.
- `signUpOnVerification` es obligatorio para registro solo-por-OTP; olvidar el callback
  produce `500 FAILED_TO_UPDATE_USER` en verify de teléfonos nuevos.
- En tests del singleton `prisma` importado por `auth.ts`, el `PrismaClient` captura
  `DATABASE_URL` en construcción (hoisted antes de los guards del test). Hay que inyectar
  `DATABASE_URL` al proceso que lanza vitest (no basta con setearlo dentro del test file).

## Alternativas descartadas

- **Supabase Auth:** lock-in al ecosistema. Migración de hashes de contraseñas es compleja.
- **Clerk:** SaaS puro, no self-hostable. ~$0.02/MAU, a 100K usuarios son ~$2,000/mes solo
  en auth.
- **Firebase Auth:** lock-in a Google Cloud. Sin portabilidad.
- **Keycloak:** sobredimensionado para este scope. Requiere JVM + configuración compleja.

## Notas de implementación

- **T5 (`backend/src/lib/auth.ts`):** config con `prismaAdapter` + plugin `phoneNumber`
  (`sendOTP: sendOtp` delega a Plivo en prod, log en dev) + `additionalFields.role` +
  `signUpOnVerification.getTempEmail`. `verifyOTP` omitido (delegado al verificador interno).
- **T6 (`backend/src/routes/index.ts`):** `router.use('/api/auth', authHandler)` con
  `authHandler = toNodeHandler(auth.handler)`, con `normalizeClientIp` delante. Smoke `auth.mount.test.ts` valida montaje sin
  PG up (sub-ruta inexistente → 404, `/health` sigue ok).
- **T7 (`backend/src/middleware/auth.ts`):** `requireAuth` valida la sesión (token Bearer o cookie) y
  enriquece `req.user`; `requireRole` chequea `user.role`.
- **T9 (`backend/__tests__/auth.otp.flow.test.ts`):** flujo send → verify → get-session →
  sign-out con `request.agent` (cookie jar) + mock de Plivo que captura el OTP del callback
  `sendOTP({phoneNumber, code})`.
- **CLI:** `npx @better-auth/cli@latest generate` (no `npx auth generate` como decía la
  proposal — el paquete principal no trae binario).
