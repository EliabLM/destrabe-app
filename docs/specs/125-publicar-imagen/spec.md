# Spec: publicar la imagen arm64 en GHCR (#125)

## Qué cambia

Un workflow nuevo, `.github/workflows/build-push.yml`, copiado del de Alfolí y adaptado al `Dockerfile` de Destrabe. Construye la imagen `linux/arm64` en un runner nativo (`ubuntu-24.04-arm`, sin emulación) y la publica en `ghcr.io/eliablm/destrabe-app`. `ci.yml` no cambia.

## Comportamiento esperado

- Se dispara con `push` a `main`, con `pull_request` solo si cambian `Dockerfile`, `.dockerignore`, `backend/docker-entrypoint.sh` o el propio workflow, y con `workflow_dispatch`.
- Solo en `main` hace login en GHCR con el `GITHUB_TOKEN` y publica, con los tags `<sha>` y `latest` y las etiquetas OCI `source` y `revision`. En un PR o en otra rama construye sin publicar.
- Caché `type=gha`.
- `permissions:` es exactamente `contents: read` y `packages: write`. No hay `pull_request_target`, `workflow_run` ni más `secrets.*` que `GITHUB_TOKEN`.
- Las acciones van fijadas por SHA, con la versión exacta en un comentario.
- El `Dockerfile` fija Node en la imagen base, así que no hay `build-arg` de versión.
- El runbook `docs/runbooks/operacion-backend.md` nombra la imagen.

## Escenarios

- PR que toca el workflow: el job construye la imagen arm64 y no publica. Es la verificación antes de fusionar.
- Fusión en `main`: la imagen queda en GHCR con `<sha>` y `latest`. Se comprueba después de fusionar.

## Fuera de alcance

Recursos, dominio y secretos en Coolify, y el despliegue automático: los hace Ops.
