# destrabe

App móvil de intermediación de servicios de grúa. Modelo de oferta libre (tipo InDriver): el cliente publica una solicitud, los operadores cercanos cotizan, y el cliente acepta la mejor oferta. El cliente paga por la app solo la reserva, que es la comisión configurable de Destrabe, y el resto se lo paga directo al operador.

> **Estado:** Fase Demo — foundation + data model + auth (OTP teléfono) + servicios (ciclo de vida) + cotizaciones (quotes/offers) + pagos simulados + app móvil (Expo Dev Build) listos. Sin tracking en vivo ni push aún.

## Fases

| Fase     | Alcance                                                                                 | Estado      |
| -------- | --------------------------------------------------------------------------------------- | ----------- |
| **Demo** | Flujo completo solicitud → oferta → aceptación. Sin pagos reales, sin tracking en vivo. | En curso    |
| **MVP**  | Pagos reales, tracking GPS, historial, calificaciones, panel admin.                     | Por estimar |

## Stack

- **App móvil:** React Native (Expo SDK) · TypeScript · React Navigation v7 · Zustand · Axios · Mapbox (`@rnmapbox/maps`)
- **Backend:** Node.js 26 · Express + TypeScript · Prisma · PostgreSQL 16 (PostGIS) · Better Auth · Zod · Pino (logs JSON)
- **Servicios externos:** FCM (push) · Plivo (OTP SMS) · Resend (email)
- **Infra:** imagen Docker desplegada con Coolify (Traefik como proxy HTTPS) · CI en GitHub Actions. Sin Redis ni colas: la expiración de servicios es un barrido en Postgres (ver `docs/runbooks/expiracion-servicios.md`)
- **Tiempo real:** la app consulta al backend periódicamente (_polling_); no hay WebSockets.

## Estructura del repositorio

```
destrabe-app/
├── app/                # App móvil (React Native + Expo)
├── frontend/           # Admin web (MVP)
├── backend/            # API Express + TypeScript
├── shared/             # @destrabe/shared — tipos y schemas Zod
├── infra/              # Docker Compose de desarrollo (Postgres + PostGIS)
├── .github/workflows/  # CI/CD
└── docs/               # Trazabilidad SDD + arquitectura
    ├── adr/            # Architecture Decision Records
    ├── architecture/   # Diagramas y diseño de arquitectura
    ├── backlog/        # Backlog de producto
    ├── roadmap/        # Roadmap y fases
    ├── specs/          # SDD — delta specs (requisitos + escenarios)
    ├── proposals/      # SDD — change proposals
    ├── designs/        # SDD — diseños técnicos
    ├── tasks/          # SDD — breakdown de tareas
    ├── testing/        # Estrategia TDD estricto
    ├── runbooks/       # Operación y despliegue
    ├── notes/          # Notas y decisiones
    ├── changelog/      # Changelog por release
    └── retros/         # Retrospectivas
```

## Documentación

- [Especificación técnica v1.0.0](./docs/architecture/spec-tecnica-destrabe-app.md) — contexto y arquitectura base
- [ADRs](./docs/adr/README.md) — decisiones, por zona del código
- [Roadmap](./docs/roadmap/) — fases Demo → MVP
- [Backlog](./docs/backlog/) — ítems de producto

## Metodología

El proyecto se desarrolla con **SDD (Spec-Driven Development)** y **TDD estricto**:

- Cada cambio sigue el ciclo `proposals → specs → designs → tasks → implementación → verificación`.
- Las decisiones arquitectónicas se registran como ADRs en `docs/adr/`.
- La estrategia y convenios de pruebas viven en `docs/testing/`.

## Feature flags

Mientras no haya clientes pagos en producción, las features nuevas no se
ponen detrás de un flag: no se exige, para desplegar más rápido. El mecanismo
existente sigue disponible y se describe en
[docs/runbooks/feature-flags.md](./docs/runbooks/feature-flags.md).

## Empezar

> Foundation (cambio-001) + Data model (cambio-002) implementados. `backend/` y `@destrabe/shared` están listos; `app/` (mobile) y `frontend/` (admin) se inicializan en cambios posteriores.

```bash
npm install                          # instala workspaces (backend, shared) y deps
npm run build -w @destrabe/shared    # compila shared -> dist/ (antes de dev backend)
npm run db:up                        # levanta Postgres+PostGIS (docker-compose.dev.yml) en :5432
npm run db:migrate                   # aplica migraciones (crea tablas/enums)
npm run dev -w @destrabe/backend     # backend en :3000 (sin DB, /health responde 503)
npm test                             # unit tests (vitest, sin DB)
npm run test:db                      # db smoke tests (requiere db:up + migración)
npm test -- --coverage               # unit + cobertura (umbral 80%)
npm run lint                         # eslint flat
npm run format                       # prettier --write
```

Prisma 7 no carga `.env` por su cuenta: `prisma.config.ts` lee `DATABASE_URL` del entorno, así que expórtala en la terminal (o cárgala con tu gestor de entorno) antes de `db:migrate` o `prisma generate`/`migrate`.

## Verificar el cambio en el worktree

Antes de abrir un PR, levante la API de su worktree con datos de prueba:

```bash
npm install && npm run build -w @destrabe/shared
npm run verificar                 # db:up, migraciones, semilla y API en :3301
npm run verificar -- --web        # además el frontend web (:3302), si el workspace existe
npm run verificar -- --sin-base   # solo la API, sin Postgres ni semilla; espera /health/live
npm run verificar:apagar          # apaga la API (y el frontend) por PID
```

- Imprime la dirección (`http://localhost:3301`) y el PID. El estado queda en `.verificar/` (ignorado por git) y el log de la API en `.verificar/api.log`.
- Los usuarios de la semilla son `+573000000001` (cliente) y `+573000000002` (operador, disponible en Bogotá); el código de ingreso es `123456`. Hay además una solicitud `PENDING` del cliente.
- Si el puerto 3301 está ocupado, dice qué proceso lo tiene y su carpeta, y no lo toca. Apagar solo termina el grupo de procesos que levantó este mismo worktree; nunca use `pkill -f`.
- `db:up` necesita Docker y el puerto 5432 libre. Con otra base local con PostGIS, exporte `VERIFICAR_DATABASE_URL` (solo `localhost` o `127.0.0.1`) y se omite `db:up`.
- Las decisiones están en [ADR-044](./docs/adr/ADR-044-verificacion-local-aislada.md).

## Dejar evidencia del cambio

Con la API levantada (`npm run verificar`), el ayudante recorre el cambio y guarda la evidencia en `.verificar/evidencia/` (ignorada por git). El recorrido es un módulo `.mjs` que escribe el dev **fuera del repo**:

```js
export default async ({ entrar, llamar, capturar, consultar }) => {
  await entrar('+573000000001');
  await llamar('GET', '/api/me');
  await capturar([
    { nombre: 'Aviso de privacidad', ruta: '/legal/privacidad' },
  ]);
  await consultar('select "phoneNumber", role from "User" limit 5', 'usuarios');
};
```

```bash
npm run evidencia -- /ruta/recorrido.mjs # levanta la API, corre el recorrido y la apaga
npm run evidencia -- /ruta/recorrido.mjs --base origin/main    # antes/ (commit base) y despues/ (esta rama), en secuencia
npm run evidencia -- consulta 'select count(*) from "User"' usuarios   # una consulta suelta
~/org/CLAUDE-VM/scripts/subir-evidencia.sh destrabe-app <rama> .verificar/evidencia
```

- `npm run evidencia -- <recorrido>` levanta la API, corre el recorrido y la apaga; acepta `--web` y `--sin-base` como `verificar`, y `--carpeta` para otro destino.
- `llamar` guarda `NN-MÉTODO-ruta.txt` con estado, cuerpo enviado y recibido; los tokens, el código del OTP enviado y los campos de contraseña quedan tapados. `entrar` usa el OTP de prueba (`123456`).
- `capturar` saca página completa en laptop (1366 px) y celular (390 px), con el nombre `pantalla-laptop-1366.png`. Playwright se busca según el [ADR-045](./docs/adr/ADR-045-ayudante-de-evidencia.md) (variable `PLAYWRIGHT_MODULOS`).
- `consultar` y `consulta` corren solo `SELECT` contra la base local y guardan `consulta-<nombre>.txt`. Necesitan `psql`.
- Con `--base`, el commit base se abre en un worktree temporal que se borra al terminar; nunca hay dos servidores a la vez.

Health check: `GET http://localhost:3000/health` → `{ "status": "ok" }`.

## Autenticación (OTP teléfono)

Auth centralizada en Better Auth (ADR-003), montada bajo `/api/auth` con `prismaAdapter` (Postgres) + plugins `phoneNumber` y `bearer`. La verificación crea una sesión persistida: el servidor devuelve cookie firmada y el header `set-auth-token` (token firmado). La app móvil guarda ese header en SecureStore y lo envía como `Authorization: Bearer …`; no utiliza el `token` sin firma del JSON. Plivo envía SMS en producción y el modo dev registra el OTP (no usar números reales en pruebas).

### Endpoints

| Método | Ruta                                   | Body / Efecto                                                                                                                                                                                                                                     |
| ------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/auth/phone-number/send-otp`      | `{ phoneNumber }` → envía código SMS (o log en dev)                                                                                                                                                                                               |
| POST   | `/api/auth/phone-number/verify`        | `{ phoneNumber, code, acceptedTermsVersion }` → `{ status, token, user }`, cookie de sesión + header `set-auth-token` firmado. `acceptedTermsVersion` (= `TERMS_VERSION`) es obligatorio para un teléfono nuevo; sin él, 400 `TERMS_NOT_ACCEPTED` |
| GET    | `/api/auth/get-session`                | `{ session, user }` o `null`                                                                                                                                                                                                                      |
| POST   | `/api/auth/sign-out`                   | revoca la sesión enviada por cookie o Bearer y borra la cookie                                                                                                                                                                                    |
| DELETE | `/api/me`                              | con sesión → anonimiza la cuenta y conserva servicios y pagos: 204; con un servicio activo, 409 `ACTIVE_SERVICE`; con una devolución pendiente, 409 `PENDING_REFUND` con `amount`; sin sesión, 401                                                |
| GET    | `/api/me/refund-cases`                 | con sesión → casos de devolución propios con su servicio y fecha máxima, paginados (`limit` 1–100, `cursor`): `{items,nextCursor}` (ADR-057, ADR-061)                                                                                             |
| GET    | `/api/admin/refund-cases`              | administrador → casos de devolución por `status` (`PENDING` por defecto o `DONE`), paginados: `{items,nextCursor}` (ADR-060); otro rol, 404                                                                                                       |
| POST   | `/api/admin/refund-cases/:id/close`    | administrador → `{note?}` marca el caso como hecho; repetirlo no cambia nada; otro rol, 404                                                                                                                                                       |
| GET    | `/legal/privacidad`, `/legal/terminos` | HTML público, sin sesión → aviso de privacidad y términos de uso (borrador, `docs/legal/`)                                                                                                                                                        |

`GET /api/me` y las rutas protegidas usan `requireAuth` → `auth.api.getSession` (cookie o Bearer con plugin); sin sesión o tras logout/expiración responden 401. Al reabrir la app se valida `/api/me` antes de reconstruir usuario/perfil; un 401 borra el token local. Cobertura de contrato sin infraestructura: `backend/__tests__/auth.mobile.contract.test.ts` ejecuta el handler Better Auth, router Express, middleware y Axios de la app con adaptador de memoria de Better Auth y bordes Prisma/Plivo simulados. No prueba Postgres, envío SMS ni ejecución en dispositivo; `npm run test:db` sigue requiriendo esos servicios. La spec histórica de cambio-003 describe rutas antiguas; la corrección vigente se documenta en `docs/specs/cambio-008-app-movil-demo/auth-lifecycle.md`.

> Roles (`UserRole`: `CLIENT` por defecto, `OPERATOR`) se enforcean con `requireAuth` / `requireRole` (`backend/src/middleware/auth.ts`). Detalles y desviaciones de la spec en `docs/adr/ADR-003-better-auth.md`.

## Servicios (ciclo de vida)

Flujo de solicitud de grúa con máquina de estados finita (FSM) y expiración por barrido periódico en Postgres (DCC-07). El cliente publica una solicitud `PENDING`; los operadores cercanos la ven vía búsqueda geoespacial PostGIS y pueden cotizarla mientras siga `PENDING` o `QUOTED`; si el cliente no acepta ninguna oferta en `SERVICE_TIMEOUT_MINUTES` (15 por defecto), se cancela.

### Endpoints

| Método | Ruta                         | Rol                       | Efecto                                                                                                                                                                       |
| ------ | ---------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/services`                  | CLIENT                    | Crea `Service` `PENDING` + `ClientProfile` (lazy upsert); `expiresAt = ahora + SERVICE_TIMEOUT_MINUTES`                                                                      |
| GET    | `/services`                  | CLIENT                    | Solicitudes propias paginadas (`limit` 1–100, default 20; cursor opaco); `{items,nextCursor}`. `paymentDueAt` solo en las que están por confirmar. Sin perfil: página vacía. |
| GET    | `/services/nearby`           | OPERATOR                  | PostGIS `ST_DWithin` sobre el origen redondeado (ADR-021): `PENDING`/`QUOTED` sin expirar, sin los ya cotizados por el operador, con `quoteCount`                            |
| GET    | `/services/:id`              | auth                      | Dueño: completo, con `refund` si hay un cobro por devolver y `refundCases` con su fecha máxima · Operador: público · Ajeno: 404                                              |
| PATCH  | `/services/:id/status`       | auth                      | Transición FSM (`assertTransition`); ilegal → 409 `INVALID_TRANSITION`; un `ACTIVE` no se cancela aquí (409 `CANCEL_CONFIRMATION_REQUIRED`)                                  |
| GET    | `/services/:id/cancellation` | dueño u operador asignado | Servicio `ACTIVE`: `{refund, refundAmount, refundableUntil}` (ADR-055) · Ajeno: 404 · Otro estado: 409                                                                       |
| POST   | `/services/:id/cancel`       | dueño u operador asignado | `{expectedRefund}` → `ACTIVE → CANCELLED` y, si hay devolución, un caso pendiente; regla distinta → 409 `REFUND_CHANGED`                                                     |
| GET    | `/services/:id/no-show`      | dueño                     | Servicio `ACTIVE`: `{reportableFrom}`, desde cuándo puede reportar que el operador no llegó (ADR-058) · Ajeno: 404 · Otro estado: 409 `NOT_REPORTABLE`                       |
| POST   | `/services/:id/no-show`      | dueño                     | `ACTIVE → CANCELLED` con el reporte y un caso de devolución completa; antes de la hora → 409 `REPORT_TOO_EARLY`; otro estado → 409 `NOT_REPORTABLE`                          |

### Máquina de estados (`serviceMachine`)

```
PENDING ──system──▶ QUOTED ──CLIENT──▶ ACTIVE ──OPERATOR──▶ COMPLETED
   │                   │
   └─CLIENT/system──▶ CANCELLED ◀──CLIENT/system──┘
```

- `PENDING → CANCELLED` y `QUOTED → CANCELLED`: CLIENT o system (expiración al vencer `expiresAt`).
- `QUOTED → ACTIVE`: CLIENT (requiere `acceptedQuoteId`; inalcanzable hasta quotes — cambio-005).
- `ACTIVE → COMPLETED`: OPERATOR.
- Cualquier transición fuera de la tabla → `ConflictError` 409.
- **Escrituras atómicas (#23)**: cada transición escribe con `updateMany` condicionado al estado de origen y comprueba `count`; si otra petición o el barrido cambió el servicio entre la lectura y la escritura → 409 `INVALID_TRANSITION`. Completar exige además el pago `CONFIRMED` en la misma condición; cancelar un `ACTIVE` pasa el pago a `FAILED` antes que el servicio, para que una confirmación concurrente no lo deje `CANCELLED` con pago `CONFIRMED`.

> Expiración (DCC-07/DCC-19, sin Redis): `expireOverdueServices()` (`backend/src/jobs/serviceExpiry.job.ts`) cancela con un solo `UPDATE` los `PENDING`/`QUOTED` con `expiresAt` vencido y notifica al cliente (log stub en demo). Corre al arrancar el servidor y cada `SERVICE_EXPIRY_SWEEP_SECONDS` (60 por defecto), con `pg_try_advisory_xact_lock` para que varias réplicas no trabajen a la vez. Es idempotente: repetirlo no duplica notificaciones. Entre el vencimiento y el siguiente barrido el servicio ya no aparece en `/nearby` ni en la vista previa del operador, porque esas consultas filtran por `expiresAt`.

## Cotizaciones (quotes/offers)

Flujo de cotizaciones que cierra el ciclo Demo core: el operador cotiza sobre un servicio `PENDING`/`QUOTED`, el cliente acepta la mejor oferta → `ACTIVE` y se crea el `Payment` pendiente con la comisión ya calculada.

### Endpoints

| Método | Ruta                   | Rol      | Efecto                                                                                                     |
| ------ | ---------------------- | -------- | ---------------------------------------------------------------------------------------------------------- |
| POST   | `/services/:id/quotes` | OPERATOR | Crea `Quote` (201) o reemplaza la suya (200); `PENDING` → `QUOTED`; notifica                               |
| GET    | `/services/:id/quotes` | auth     | Dueño/admin: todas + tipo de grúa, `commission` y `operatorAmount` · Operador: solo las suyas · Ajeno: 404 |
| POST   | `/quotes/:id/accept`   | CLIENT   | `QUOTED → ACTIVE` (CLIENT); setea `acceptedQuoteId`; crea `Payment` stub                                   |
| GET    | `/quotes/estimate`     | OPERATOR | Comisión y neto de un `amount`, con el mismo cálculo que el `Payment`                                      |

### Reglas clave

- **OperatorProfile requerido** para cotizar (422 `OPERATOR_PROFILE_REQUIRED` si no tiene). No hay lazy upsert — `truckType`/`licensePlate` son campos required.
- **Operador disponible**: solo cotiza un operador con `available = true` (409 `OPERATOR_NOT_AVAILABLE`).
- **Importe (DCC-08)**: pesos COP enteros entre `QUOTE_AMOUNT_MIN_COP` (50.000) y `QUOTE_AMOUNT_MAX_COP` (2.000.000), definidos en `shared/src/schemas/inputBounds.schema.ts`. Un decimal o un valor fuera de rango → 400. Aceptar una cotización guardada por debajo del mínimo sigue permitido.
- **Tiempo de llegada (#244)**: `estimatedMinutes` es obligatorio, un entero entre `QUOTE_ARRIVAL_MIN_MINUTES` (5) y `QUOTE_ARRIVAL_MAX_MINUTES` (120); si no, 400. Las cotizaciones guardadas sin ese dato se siguen viendo y aceptando ([ADR-054](./docs/adr/ADR-054-tiempo-de-llegada-obligatorio.md)).
- **Una cotización por operador y servicio**: `@@unique([serviceId, operatorProfileId])`. Si el operador vuelve a cotizar mientras el servicio está `PENDING`/`QUOTED`, la nueva reemplaza la anterior (mismo `id`, responde 200). La fila del servicio se bloquea (`FOR UPDATE`) para que una aceptación simultánea no cobre un importe distinto del guardado.
- **Servicio vencido sin barrer (#23)**: cotizar y aceptar exigen `expiresAt` en el futuro dentro de la transacción; si venció aunque siga `PENDING`/`QUOTED` → 409 `SERVICE_EXPIRED`.
- **Múltiples operadores** pueden cotizar sobre un servicio `QUOTED` (la primera cotización transiciona `PENDING → QUOTED`; las siguientes no transicionan).
- **Doble-accept protegido**: `acceptedQuoteId @unique` a DB-level + check `status === ACTIVE` → 409 `ALREADY_ACCEPTED`. Race condition en `prisma.$transaction` captura `P2002`.
- **Payment y comisión (DCC-08)**: al aceptar se crea el `Payment` `PENDING` con `amount = quote.amount`, `commission = round(amount × PAYMENT_COMMISSION_RATE / 100)` y `operatorAmount = amount − commission` (`backend/src/services/commission.ts`, tasa 10 % por defecto). Es el único sitio donde se calcula: `init` y el webhook usan los importes guardados.
- **Intentos de pago (#234)**: cada cobro es una fila de `PaymentAttempt` con referencia y valor propios. Un cobro aprobado que no puede confirmar el servicio queda `REFUND_PENDING` ([ADR-051](./docs/adr/ADR-051-intentos-de-pago.md)) y abre un caso de devolución ([ADR-057](./docs/adr/ADR-057-caso-por-cobro-sin-confirmar.md)).
- **Borrados**: `Service.client`, `Quote.operator` y `Payment.service` son `onDelete: Restrict`. Borrar un usuario con servicios, cotizaciones o pagos falla; el borrado de cuenta se hará anonimizando (DCC-14).
- **Notificación**: `notifyClient(service, 'quote_received')` en **cada** quote (no solo la primera).

> La FSM (`serviceMachine.ts`) no se modifica — las transiciones `PENDING→QUOTED` (system) y `QUOTED→ACTIVE` (CLIENT) ya estaban definidas en cambio-004; cambio-005 solo las invoca. Detalles en `docs/designs/cambio-005-quotes/design.md`.

## Licencia

Por definir.
