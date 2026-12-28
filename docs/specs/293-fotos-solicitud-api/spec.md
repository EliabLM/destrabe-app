# Spec — 293: fotos de la solicitud en la API

**Basado en:** `docs/proposals/293-fotos-solicitud-api/proposal.md` · **Capability:** `service-lifecycle` (modificada) · **ADR:** 021, 022, 063, 064

## REQ-PH-001: disponibilidad

- `GET /api/photos` (con sesión) responde `{ available, maxPerService, maxBytes }`.
- Las cinco variables `S3_*` van todas o ninguna. Con algunas, el arranque falla y nombra las que faltan.
- Sin bucket, `available` es `false`, subir o quitar responde 503 `PHOTOS_UNAVAILABLE`, las vistas traen `photos: []` y pedir una foto responde 404. Lo demás funciona igual.

## REQ-PH-002: subir

`POST /services/:id/photos`, cuerpo binario de la imagen.

- Solo el cliente dueño. Otro cliente o un servicio que no existe: 404. Otro rol: 403.
- Solo mientras la solicitud recibe cotizaciones (`PENDING` o `QUOTED` sin vencer). Si no: 409 `PHOTOS_LOCKED`.
- Máximo 3 fotos por solicitud: la cuarta responde 409 `PHOTO_LIMIT_REACHED`. Dos subidas a la vez nunca dejan más de 3.
- Responde 201 con `{ id }`.

```gherkin
Escenario: dos subidas a la vez con dos fotos guardadas
  Dada una solicitud abierta con 2 fotos
  Cuando el dueño sube 2 fotos a la vez
  Entonces una responde 201 y la otra 409 PHOTO_LIMIT_REACHED
  Y la solicitud queda con 3 fotos
```

## REQ-PH-003: la imagen

- Se aceptan JPEG, PNG y WebP, según su contenido y no según el encabezado. Otro archivo, o una imagen dañada: 400 `INVALID_IMAGE`.
- Más de `maxBytes` (5 MB): 413 `PHOTO_TOO_LARGE`.
- Más de 64 megapíxeles: 413 `PHOTO_TOO_MANY_PIXELS`. Una foto de cámara de celular de 48 o 50 MP se acepta.
- Un fallo al procesar que no es del archivo (memoria, librería) responde 500 y queda en el log.
- Se guarda una copia nueva en JPEG, girada según su orientación y de 1600 px como máximo por lado, sin EXIF ni GPS.

```gherkin
Escenario: la ubicación oculta desaparece
  Dada una foto JPEG con coordenadas GPS en su EXIF
  Cuando el dueño la sube
  Entonces el archivo guardado en el bucket no tiene EXIF
```

## REQ-PH-004: quitar

`DELETE /services/:id/photos/:photoId`: mismos permisos y estados que subir. Responde 204 y la foto deja de verse. Una foto de otra solicitud o que no existe: 404.

## REQ-PH-005: quién ve una foto

`GET /services/:id/photos/:photoId` entrega la imagen (`image/jpeg`, `Cache-Control: private, no-cache`, `ETag`) a:

| Quién                         | Cuándo                                    |
| ----------------------------- | ----------------------------------------- |
| Cliente dueño y administrador | Siempre                                   |
| Cualquier operador            | Mientras la solicitud recibe cotizaciones |
| Operador asignado             | Mientras el servicio no esté cancelado    |

Los demás, y una foto que no es de ese servicio, reciben 404.

## REQ-PH-006: vistas

- `photos: [{ id }]`, de la más antigua a la más nueva, en la vista previa del operador (`GET /services/nearby` y `GET /services/:id`), en el detalle del dueño y del administrador y en el del operador asignado.
- La vista del operador asignado con el servicio cancelado trae `photos: []`.
- La lista del operador (`GET /api/operator/services`) no cambia (ADR-021).

## REQ-PH-007: límite por usuario

Cada intento de subida cuenta. Pasado `PHOTO_UPLOADS_PER_HOUR` (20 por defecto) en la última hora, responde 429 `TOO_MANY_PHOTO_UPLOADS` sin leer el archivo.

## REQ-PH-008: bucket caído

- Si el bucket falla al subir, responde 503 `PHOTO_STORAGE_UNAVAILABLE` y no queda registro de la foto.
- Si falla al entregar, responde 503 con el mismo código.
- Un bucket que acepta la conexión y no contesta se corta a los 20 s (3 s para conectar) y responde el mismo 503.
- Si la base rechaza la foto después de subirla (límite o estado), se borra del bucket.
