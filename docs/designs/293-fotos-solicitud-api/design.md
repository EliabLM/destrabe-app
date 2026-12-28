# Design — 293: fotos de la solicitud en la API

**Spec:** `docs/specs/293-fotos-solicitud-api/spec.md`.

## D1 — Esquema

- `ServicePhoto`: `id` (UUID generado antes de subir), `serviceId` (`Cascade`), `key` `@unique` y `createdAt`. Índice por `serviceId, createdAt`.
- `PhotoUploadLog`: `userId` y `createdAt`, con índice por los dos. Guarda los intentos para el límite por hora; se borran los de más de un día al escribir.
- Migración `20261230120000_service_photos`, solo aditiva.

## D2 — Bucket

- `lib/photoStorage.ts`: `photoStorageFromEnv(env)` devuelve `null` sin bucket o un `S3PhotoStorage` con `put`, `get` y `delete`. Usa `@aws-sdk/client-s3` con estilo de ruta (OCI lo exige), como POS. Un error de red o un 5xx se vuelve `PhotoStorageError` (503 `PHOTO_STORAGE_UNAVAILABLE`). Cada operación corta a los 20 s con `abortSignal`, conectar a los 3 s y una pausa en la respuesta, a los 20 s (`requestTimeout` con `throwOnRequestTimeout`).
- `env.ts` valida las cinco variables `S3_*`: todas o ninguna.
- `createApp({ photoStorage })` la recibe; por defecto la construye desde `env`. Las rutas la leen de `app.locals`. Las pruebas pasan un `S3PhotoStorage` real que apunta a un bucket falso en `node:http`: solo se reemplaza la red.
- Clave: `service-photos/<serviceId>/<photoId>.jpg`.

## D3 — Imagen

`lib/photoImage.ts` con `sharp` (binarios para `linux-arm64`, la imagen Docker): detecta el tipo por los primeros bytes, lee solo el encabezado y rechaza más de 64 megapíxeles (413), que admite las cámaras de 48 y 50 MP con `concurrency(1)`, gira según EXIF, reduce a 1600 px y codifica JPEG calidad 80. `sharp` no copia los metadatos salvo que se le pida.

## D4 — Subir (orden)

1. Sesión y rol `CLIENT`; bucket configurado.
2. Lee el servicio: dueño (si no, 404), abierto (409) y menos de 3 fotos (409), sin bloquear: evita leer y subir lo que se va a rechazar.
3. Límite por usuario en una transacción con `pg_advisory_xact_lock` por usuario: cuenta la última hora y registra el intento.
4. Lee el cuerpo con `express.raw` y el tope de 5 MB (413).
5. Vuelve a codificar (400) y sube al bucket (503).
6. Transacción: `lockActiveAccount` (ADR-026), `Service FOR UPDATE`, vuelve a comprobar estado y cantidad, y crea la fila. Si falla, borra el objeto del bucket y propaga el error.

El cerrojo del servicio ordena las subidas entre sí y frente a aceptar una cotización, que cambia el estado con condición (ADR-023).

## D5 — Quitar

Transacción con `Service FOR UPDATE`: comprueba dueño, estado y foto, y borra la fila. Después borra el objeto. Si el bucket falla, queda un archivo sin registro que limpia #294; la foto ya no se ve.

## D6 — Ver

`canSeePhotos(service, user, operatorProfileId)` en `serviceAccess.ts` resume la tabla de REQ-PH-005. La ruta responde 304 si el `If-None-Match` coincide, después de comprobar el permiso y sin ir al bucket: el contenido de una foto no cambia.

## D7 — Vistas

- `toOperatorPreview` recibe `photos`. `toOperatorCancelledView` las cambia por `[]`.
- `GET /services/nearby` las agrega con `json_agg` en la misma consulta.
- Sin bucket, `photos` siempre es `[]`.

## Pruebas

- Base de datos (`db/servicePhotos.lifecycle.test.ts`): subir, quitar, límite de 3 y su carrera, fijas al aceptar y libres al liberar (ADR-050), tabla de permisos, vista previa y cercanos, archivo que no es imagen, tamaño, EXIF con GPS, límite por hora, bucket caído y sin bucket.
- Unitarias: `env` con las variables `S3_*`.
