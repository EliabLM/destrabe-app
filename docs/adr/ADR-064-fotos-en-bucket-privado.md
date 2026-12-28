# ADR-064: las fotos van en un bucket privado y las entrega la API

**Fecha:** 27 de diciembre de 2026 (#284)
**Estado:** Aceptado. Las fotos de la solicitud, en la API desde #293 y en la app desde #295; el borrado, desde #294; la foto de la grúa, pendiente en #296
**Aplica a:** las fotos de la solicitud y la foto de la grúa, `backend/src/lib/photoStorage.ts`, `backend/src/lib/photoImage.ts`, `backend/src/services/servicePhotos.ts`, `backend/src/services/photoCleanup.ts`, `backend/src/jobs/photoCleanup.job.ts` y `backend/src/routes/photos.routes.ts`

## Contexto

La app pedía un enlace a una foto alojada en otro sitio. Destrabe no controlaba quién la veía ni podía borrarla.

## Decisión

- **Las fotos se guardan en un bucket privado de OCI, propio de Destrabe.** La API las entrega con sesión y permiso; sin permiso responde 404 (ADR-022).
- **El backend vuelve a codificar cada imagen.** Así comprueba que lo es y borra los datos ocultos, como la ubicación. No confía en lo que envía el teléfono.
- **Primero se crea la solicitud y después suben las fotos.** Una foto que falla no impide pedir la grúa.
- **Las fotos de una solicitud se borran 90 días después de que termina, se cancela o vence**, y al eliminar la cuenta. Ese plazo deja margen para un reclamo.
- **Sin bucket configurado, la app oculta las fotos** y lo demás funciona.

## Consecuencias

- Cada foto pasa por el backend, que gasta memoria y red al recibirla y al entregarla.
- Borrar en el bucket y en la base no es una sola operación. La foto sale de `ServicePhoto` y su archivo entra en `PhotoDeletion` en la misma sentencia; un proceso cada 15 minutos borra esos archivos y reintenta en cada pasada los que fallen (#294).
- El plazo de 90 días cuenta desde `Service.updatedAt` de un servicio `COMPLETED` o `CANCELLED`: todos los caminos que lo terminan o cancelan lo escriben. Una escritura posterior alarga el plazo, nunca lo acorta. Un camino nuevo que escriba un servicio terminado lo alarga también.
- Al eliminar la cuenta, las fotos de sus solicitudes salen de la base en la misma transacción (ADR-026) y sus archivos quedan en `PhotoDeletion`.
- El mismo proceso borra los archivos bajo `service-photos/` sin fila en `ServicePhoto` y con más de una hora en el bucket; la hora protege una subida en curso. Si son más de 20, o más de 3 y más de la mitad de lo listado, no borra ninguno y deja un error: una base vacía o de otro entorno con las variables `S3_*` de producción vería todo el bucket sin registro. Cada entorno necesita su propio bucket. Para eso la llave necesita permiso de listar. Otra carpeta, como la de la foto de la grúa (#296), debe sumar su propia limpieza.
- Una foto se sube al bucket antes de guardar su fila. Si la base la rechaza, se borra del bucket; si ese borrado falla, queda un archivo sin registro que nadie ve. Así nunca hay una fila de una foto que no existe.
- Al quitar una foto se borra primero la fila. Si el bucket falla después, la foto ya no se ve y el archivo queda sin registro hasta la limpieza.
- La API entrega cada foto con `Cache-Control: private, no-cache` y su `ETag`: el teléfono vuelve a preguntar y, si tiene la misma, recibe 304 después de comprobar el permiso.
- La app (#295) reduce cada foto a 1600 px por lado y la guarda en JPEG antes de enviarla, con `expo-image-manipulator`. La cámara y la galería usan `expo-image-picker`, dos módulos nativos: hace falta un APK nuevo. La galería abre el selector del sistema, que no pide permiso; la cámara sí, y si se niega la app dice cómo activarlo y deja enviar sin fotos.
- La app crea la solicitud y, con su `id`, sube las fotos desde un almacén en memoria (`pendingPhotosStore`) que sigue aunque cambie la pantalla. Una foto que falla queda como «No se subió» en el detalle, con «Reintentar» para las que faltan. Si el teléfono se cierra antes de subirlas, esas fotos se pierden y el cliente las agrega de nuevo desde el detalle.
- La app pregunta a `GET /api/photos` si hay fotos; si responde que no, o falla, no muestra la opción.
- Sin las cinco variables `S3_*` no hay bucket: `GET /api/photos` responde `available: false`, subir responde 503 `PHOTOS_UNAVAILABLE` y las vistas traen `photos: []`.

## Alternativas descartadas

- Bucket público: cualquiera con el enlace vería la foto.
- Enlaces firmados del proveedor: siguen sirviendo hasta que vencen, aunque el permiso cambie.
- Disco del servidor: ocupa el espacio que comparten las demás apps.
