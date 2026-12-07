# Spec — 25: limpieza del backend (404, caducados y placas)

**Issue:** #25 (parte 2 de 3) · **Tipo:** chore

## Qué cambia

1. `router.use('/api', invitationRouter)` aplica `requireAuth` a **cualquier** `/api/*` que no haya resuelto antes: una ruta inexistente responde 401 en lugar de 404.
2. `Verification` y `Session` caducadas nunca se borran.
3. `licensePlate` se guarda tal como llega (`abc-123`, `ABC 123`).
4. `Message` y `Review` no tienen rutas ni código que los use.

## REQ-LB-001: rutas desconocidas bajo `/api` responden 404

El router de invitaciones se monta solo en sus prefijos concretos (`/api/admin/operator-invitations` y `/api/operator/invitations`), con `requireAuth` dentro de ellos.

```gherkin
Escenario: ruta desconocida sin sesión
  Cuando se pide GET /api/no-existe
  Entonces responde 404 con code NOT_FOUND
Escenario: las invitaciones siguen protegidas
  Cuando se pide POST /api/admin/operator-invitations sin sesión
  Entonces responde 401
```

## REQ-LB-002: limpieza periódica de caducados

Un trabajo periódico borra las filas de `Verification` y `Session` con `expiresAt` en el pasado, cada hora y una vez al arrancar. Se registra en `steps` de `server.ts`, de modo que se detiene (esperando la pasada en curso) antes de `prisma.$disconnect()`. Escribe con `logger`: una línea `info` con los conteos si borró algo y un `error` si falla (la siguiente pasada sigue).

```gherkin
Escenario: borra solo lo caducado
  Dado una Verification y una Session caducadas y otras vigentes
  Cuando corre la limpieza
  Entonces se borran las caducadas, las vigentes quedan y devuelve los conteos
Escenario: apagado ordenado
  Cuando se cierra el servidor
  Entonces la limpieza se detiene antes que la conexión a la BD
Escenario: fallo
  Cuando la limpieza lanza un error
  Entonces se registra con logger.error y el intervalo sigue
```

## REQ-LB-003: normalización de placas

`licensePlate` se recorta, se pasa a mayúsculas y se le quitan espacios y guiones antes de validar. Formato colombiano: tres letras y tres dígitos (`AAA123`), o tres letras, dos dígitos y una letra (`AAA12B`, motos). Otro formato → 400.

```gherkin
Escenario: normaliza
  Dado licensePlate " abc-123 "
  Entonces el perfil se guarda con "ABC123"
Escenario: moto
  Dado licensePlate "xyz12a"  Entonces se guarda "XYZ12A"
Escenario: formato inválido
  Dado licensePlate "12345"  Entonces 400
```

## Decisión: `Message` y `Review`

Se **mantienen** para el MVP (chat entre cliente y operador y calificaciones están en el alcance del MVP del README). No se tocan el esquema ni las migraciones; cuando se implementen, entran con su propia spec.
