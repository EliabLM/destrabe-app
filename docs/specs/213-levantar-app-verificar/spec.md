# Spec — 213: levantar la app del worktree para verificar

**Issue:** #213 · **Tipo:** chore · **Padre:** #212

## Qué cambia

El dev no tiene cómo ver su cambio funcionando antes del PR. Se agrega un comando del repo que levanta la API del worktree en el puerto 3301 con datos de prueba y otro que la apaga por PID.

## REQ-VER-001: levantar

`npm run verificar` levanta la API del worktree donde se corre:

1. Si el puerto está ocupado, dice qué proceso lo tiene (PID, comando y carpeta de trabajo) y termina con error sin tocarlo.
2. Arranca Postgres con `npm run db:up`, aplica las migraciones con `prisma migrate deploy` y siembra los datos de desarrollo (idempotente).
3. Arranca la API en un grupo de procesos propio, con un entorno armado desde cero: solo variables de desarrollo fijas, nunca las del entorno de quien lo lanza.
4. Espera a que `/health` responda 200 e imprime la dirección y el PID.

Solo usa una base local: `VERIFICAR_DATABASE_URL` se acepta únicamente si apunta a `localhost` o `127.0.0.1`; con ella no se corre `db:up`.

```gherkin
Escenario: puerto libre
  Cuando se corre npm run verificar
  Entonces imprime "http://localhost:3301" y el PID, y GET /health responde 200
Escenario: puerto ocupado por otro proceso
  Dado un proceso que escucha en el puerto
  Cuando se corre npm run verificar
  Entonces termina con error, dice el PID, el comando y la carpeta de ese proceso, y el proceso sigue vivo
Escenario: base remota
  Dado VERIFICAR_DATABASE_URL con un host que no es local
  Entonces termina con error sin arrancar nada
```

## REQ-VER-002: solo la API por defecto

El `frontend` web se levanta solo con `--web`. Si el workspace `frontend` no tiene `package.json`, `--web` termina con error y dice que no hay frontend web.

## REQ-VER-003: apagar

`npm run verificar:apagar` termina el grupo de procesos que levantó este worktree (el PID del estado guardado y sus hijos), espera a que desaparezcan y borra el estado. Nunca busca por nombre. Si no hay estado, lo dice y termina bien.

```gherkin
Escenario: apagado
  Dado la API levantada
  Cuando se corre npm run verificar:apagar
  Entonces ningún proceso del grupo sigue vivo y el puerto queda libre
```

## REQ-VER-004: sin base (diagnóstico)

`--sin-base` salta Postgres, migraciones y semilla, y espera `/health/live`. Sirve para probar el arranque donde no hay PostGIS.

## Semilla de desarrollo

Un cliente (`+573000000001`) y un operador disponible con su perfil (`+573000000002`), más una solicitud `PENDING` en Bogotá. El entorno de la API fija `OTP_TEST_NUMBERS` con esos teléfonos y `OTP_TEST_CODE=123456`, que solo valen fuera de producción (ADR-017).

## Pruebas

- Unitarias: validación del host de la base, armado del entorno, lectura del puerto ocupado, avisos de error.
- Sin base, con proceso real: levanta con `--sin-base` en un puerto libre, espera respuesta, apaga y comprueba que no queda ningún proceso del grupo.
- Con base (`npm run test:db`, en el CI): el mismo ciclo completo con migraciones y semilla.

## Fuera de alcance

El recorrido con Playwright y la subida de evidencia (#214, #215).
