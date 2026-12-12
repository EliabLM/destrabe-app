# ADR-040: qué reemplazan las pruebas del backend

**Fecha:** 15 de noviembre de 2026 (DES-01; #12, #21, #55 y #166 la amplían)
**Estado:** Aceptado
**Aplica a:** `backend/__tests__/`, `vitest.config.ts`, `vitest.db.config.ts` y `vitest.coverage.config.ts`

## Contexto

Una prueba que reemplaza de más pasa aunque falle lo que se quería comprobar: la sesión, los permisos o un envío de SMS que cuesta dinero.

## Decisión

Las pruebas de rutas sin base pueden reemplazar la sesión (`lib/auth`), Prisma y, si hace falta, un servicio. Comprueban la respuesta de la ruta, no el ingreso ni la base: eso lo cubren las de `db/` y las de ingreso.

- **Ninguna prueba envía un SMS.** Las que piden un código reemplazan `plivo.ts` o `fetch`. `db/auth.otp.demoLog.test.ts` deja `plivo.ts` real, lee el código del log y simula `fetch` para detectar cualquier llamada.
- **El ingreso corre con Better Auth de verdad.** `auth.mobile.contract.test.ts` y `auth.terms.test.ts` reemplazan la base por un adaptador en memoria, además del SMS y de sus límites, que tienen pruebas propias con base. El contrato móvil usa también las funciones y los interceptores de axios de la app, sin almacén de cookies, como la app con su token Bearer.
- **Para afirmar que el servidor rechaza un token, la prueba lo vuelve a enviar.** El interceptor lo borra al recibir un 401. Sin reponerlo, el siguiente 401 saldría de no llevar token.
- **Un rechazo anterior a la base se prueba con `prisma` vacío.** Si el código llegara a consultar la base, fallaría con otro error.
- **La cobertura suma las pruebas unitarias y las de base.** Las rutas se ejercitan sobre todo en los contratos con Postgres. `npm run test:coverage` necesita `DATABASE_URL` y corre en el job «Contratos DB».

## Consecuencias

- Una prueba nueva que pida un código debe reemplazar `plivo.ts` o `fetch`.
- Medir solo las unitarias deja la cobertura por debajo de lo que de verdad se prueba.
- Las pantallas de la app siguen su propia regla ([ADR-039](./ADR-039-pruebas-de-pantalla.md)).
