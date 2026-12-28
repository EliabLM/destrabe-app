# Design — 294: borrar las fotos a los 90 días y al eliminar la cuenta

**Spec:** `docs/specs/294-borrado-fotos/spec.md`.

## D1 — Lista de archivos por borrar

- Tabla `PhotoDeletion`: `key` (llave primaria), `createdAt` y `nextAttemptAt`. Migraciones `20261231120000_photo_deletions` y `20261231130000_photo_deletion_retry`, solo aditivas.
- Quitar fotos de la base y anotar sus archivos va en una sola sentencia: `WITH gone AS (DELETE FROM "ServicePhoto" … RETURNING key) INSERT INTO "PhotoDeletion" … ON CONFLICT DO NOTHING`. Así una foto nunca deja de verse sin que su archivo quede anotado.

## D2 — Cuándo terminó un servicio

Se usa `Service.updatedAt` de los servicios `COMPLETED` y `CANCELLED`. Todos los caminos que terminan o cancelan un servicio lo escriben (Prisma con `@updatedAt`; el barrido de vencimiento con `NOW()`), y un servicio terminado ya no cambia de estado. Una escritura posterior solo alarga el plazo, nunca lo acorta. Se descartó una columna `closedAt`: habría que escribirla en cada camino, y los que vengan pueden olvidarla.

## D3 — Pasada (`services/photoCleanup.ts`)

`cleanUpPhotos({ storage, now, signal })`:

1. Anota las fotos vencidas: servicios `COMPLETED` o `CANCELLED` con `updatedAt <= now - 90 días` (D1).
2. Vacía la lista: toma hasta 200 claves por `nextAttemptAt` y borra cada archivo. Si lo logra, o si el bucket responde 404, quita la clave con `deleteMany`. Si falla, la clave pasa al final (`nextAttemptAt = now`) y sigue con la siguiente. Tras 5 fallos seguidos deja el resto para la siguiente pasada: el bucket probablemente está caído y cada intento puede tardar 20 s.
3. Busca archivos sin registro: lista `service-photos/` y toma los de más de una hora sin fila en `ServicePhoto`. **Salvaguarda:** si son más de 20, o más de 3 y más de la mitad de lo listado, no borra ninguno y deja un `error` con `event: photo_orphan_guard`. Así una base vacía o de otro entorno no vacía el bucket. Si no, los borra uno a uno con la misma regla de fallos. Si el bucket no lista, se deja para la siguiente pasada.

Entre un archivo y otro revisa `signal`: al apagar, termina el que lleva y sale. Dos réplicas a la vez no se estorban: borrar en S3 una clave que ya no existe responde 204 (o 404, que cuenta como hecho) y quitarla de la lista con `deleteMany` no falla si la otra ya lo hizo.

## D4 — Eliminar la cuenta

`deleteAccount` anota las fotos de las solicitudes del cliente (D1) dentro de su transacción, después de bloquear la fila de `User` (`FOR UPDATE`). Subir una foto ya bloquea esa fila (`FOR SHARE`, ADR-026) antes de crear el registro: o el borrado la ve y la anota, o la subida encuentra la cuenta eliminada, responde 409 y borra su archivo.

## D5 — Bucket

`PhotoStorage.list(prefix)` devuelve `{ key, lastModified }` de todas las páginas (`ListObjectsV2`). La llave de OCI necesita permiso para listar (`OBJECT_INSPECT`); sin él la pasada solo omite el paso 3 y lo deja en el log.

## D6 — Proceso

`jobs/photoCleanup.job.ts` con `startPeriodicJob`, cada 15 minutos. `startServer` construye el bucket una vez, se lo pasa a `createApp` y al proceso, y no lo arranca sin bucket. `server.ts` lo registra en `steps` para detenerlo antes de cerrar Prisma.

## Pruebas

- Base de datos (`db/photoCleanup.lifecycle.test.ts`), con el bucket falso de #293 y `now` fijado en la prueba (ADR-041): 89 y 90 días; abiertas y activas no se borran; eliminar la cuenta con el bucket caído y reintento; archivos sin registro, recientes y de otra carpeta; la salvaguarda con base vacía y con más de 20; dos pasadas a la vez; una clave que siempre falla; el 404 al borrar; el operador asignado tras eliminar la cuenta; carrera entre eliminar la cuenta y subir una foto, repetida `ROUNDS` veces.
- Unitarias: `startServer` arranca y detiene el proceso solo con bucket.
