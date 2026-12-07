# Spec 67: CI de arranque y apagado de la imagen, y HEALTHCHECK

Issue: #67 (DCC-29). Depende de #65 (script de entrada y apagado ordenado).

## Qué cambia

El job `docker` de `.github/workflows/ci.yml` hoy solo construye la imagen y mira
la versión de Node. Un script de entrada roto (permisos, ruta, falta de `exec`)
no se vería hasta el despliegue. Además la imagen no trae `HEALTHCHECK` y la base
`bookworm-slim` no tiene `curl` ni `wget`.

## Requisitos

1. El `Dockerfile` declara `HEALTHCHECK` contra `/health/live` ejecutado con
   `node`; no instala `curl` ni `wget`.
2. El job `docker` tiene un servicio Postgres (`imresamu/postgis:16-3.4`, igual
   que "Contratos DB") y arranca la imagen con variables mínimas de producción
   de prueba (sin secretos reales).
3. El job espera `GET /health/live` = 200 y comprueba `/health/ready` = 200
   (las migraciones corrieron).
4. El job comprueba que `/proc/1/comm` es `node` dentro del contenedor.
5. El job comprueba que el contenedor llega a `healthy`.
6. `docker stop` termina con código 0 en menos de 10 s y el log contiene
   `shutdown complete`.
7. Si la migración falla, el contenedor sale y el job falla (no se queda
   esperando indefinidamente).

## Escenarios

- Se quita `exec` del script: PID 1 es `sh`, el paso del PID 1 falla.
- `docker-entrypoint.sh` sin permiso de ejecución: el contenedor no arranca y
  el job falla.
- Migración rota: el contenedor sale; la espera de `/health/live` lo detecta.

## Verificación

Vitest lee `Dockerfile` y `ci.yml` (requisitos 1 a 6 como texto). El
comportamiento real solo se prueba en el CI; el PR anota la prueba de fallo con
`exec` quitado.
