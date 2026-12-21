# AGENTS.md

Destrabe es una app móvil de intermediación de servicios de grúa. El repo es un monorepo npm con los workspaces `app` (React Native + Expo), `backend` (Express + Prisma) y `shared` (`@destrabe/shared`, tipos y schemas Zod).
**Antes de cambiar código**, busque su zona en el índice de decisiones, [docs/adr/README.md](./docs/adr/README.md), y lea los ADR que le aplican. El código no los menciona.
La documentación vive en `docs/`. Cada cambio sigue SDD (`proposals → specs → designs → tasks`) y TDD estricto (`docs/testing/estrategia.md`).
Stack, estructura y comandos: [README.md](./README.md).

## Comandos

```bash
npm install
npm run build -w @destrabe/shared   # antes de probar el backend
npm run db:up && npm run db:migrate # Postgres + PostGIS local
npm test                            # unitarias (sin DB)
npm run test:db                     # contratos con DB
npm run lint && npm run format:check
npm run lint:comentarios            # control de la base de comentarios (compara con origin/main)
npm run lint:bajar-base             # bajar la base después de borrar comentarios
npm run build
```

## Convenciones

- La rama base es `main`. Una rama corta por actividad: `feature/`, `fix/`, `hotfix/`, `chore/`, `docs/` + `<issue>-<tema>`. La rama `develop` está archivada en el tag `archive/develop`.
- SDD proporcional: `feature/` lleva el ciclo completo; `fix/` y `chore/` que cambian código, un `docs/specs/<issue>-<tema>/spec.md` breve; `docs/` nada.
- TDD estricto: un commit `test(...)` que falla (RED) antes del que lo arregla (GREEN).
- Commits y títulos de PR en Conventional Commits (skill `commits`). El CI rechaza las líneas de commit de más de 72 caracteres.
- Sin feature flags en las features nuevas (el mecanismo existente se documenta en `docs/runbooks/feature-flags.md`).
- Sin secretos en el repo: los `.env.example` llevan solo marcadores. Variables validadas en `backend/src/lib/env.ts`.
- El código TypeScript y JavaScript va **sin comentarios** (regla `destrabe/sin-comentarios`). Una decisión que no es obvia va en un ADR (`docs/adr/`); algo a medias, en un issue; lo demás sobra. Solo pasan las directivas de herramientas (`eslint-disable` con el nombre de la regla, `@ts-expect-error`, `/// <reference>`, `@type` en JavaScript, `#__PURE__`, `#!`).
- Los comentarios viejos están en `eslint-suppressions.json` y solo pueden bajar. Si borra alguno o borra el archivo, ejecute `npm run lint:bajar-base` desde la raíz y suba el cambio. Para limpiar una zona completa use la skill `/delete-comment <carpeta>`. Si mueve un archivo, cambie su ruta en la base. No la amplíe ni desactive la regla: el CI falla.
- Logs del backend con `logger` (`backend/src/lib/logger.ts`), nunca `console`. Un proceso de fondo nuevo se registra en `steps` de `backend/src/server.ts` para detenerse antes de cerrar Prisma.

## Migraciones y rollback

- Las migraciones de Prisma son **solo aditivas** (tablas, columnas nulas o con valor por defecto, índices). Nada de `DROP`, renombrar o cambiar un tipo en la misma versión que deja de usar la columna: se hace en dos despliegues.
- Se aplican al arrancar la imagen (`backend/docker-entrypoint.sh`).
- Rollback: desplegar la imagen anterior (sigue funcionando porque la migración es aditiva) y, si hace falta deshacer el esquema, ejecutar un SQL revisado aparte (ejemplo: `docs/runbooks/DES-02b-rollback.sql`). No se editan migraciones ya aplicadas.

## Despliegue

Coolify + Traefik. Cambios en `.github/` los fusiona el dueño del repo. Operación y logs: `docs/runbooks/operacion-backend.md`.

## Agent skills

### Issue tracker

GitHub Issues de EliabLM/destrabe-app (con `gh`), siguiendo las etiquetas del equipo. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` en la raíz + `docs/adr/`. See `docs/agents/domain.md`.
