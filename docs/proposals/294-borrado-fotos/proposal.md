# Propuesta — 294: borrar las fotos a los 90 días y al eliminar la cuenta

**Issue:** #294 · **Spec padre:** #284 · **Rama:** `feature/294-borrado-fotos`

## Por qué

Desde #293 las fotos de una solicitud se guardan en el bucket y nada las borra. El ADR-064 promete borrarlas 90 días después de que el servicio termina, se cancela o vence, y al eliminar la cuenta. Además, una foto que no se pudo borrar del bucket queda ahí para siempre.

## Qué cambia

- Un proceso periódico del backend borra las fotos cuyo servicio terminó o se canceló hace 90 días o más. No toca las de una solicitud abierta ni las de un servicio por confirmar o activo.
- Al eliminar la cuenta, las fotos de las solicitudes del cliente dejan de verse en la misma transacción, aunque el bucket falle.
- Los archivos por borrar quedan en una lista en la base. El proceso los borra del bucket y, si falla, lo vuelve a intentar en la siguiente pasada, hasta lograrlo.
- El mismo proceso borra los archivos de fotos de solicitudes que están en el bucket sin registro en la base.
- El proceso se detiene antes de cerrar Prisma al apagar el servidor.

## Alternativas descartadas

- Borrar en el bucket dentro de la transacción: una llamada de red bloquearía filas y, si el bucket falla, impediría eliminar la cuenta.
- Columna nueva con la fecha de cierre del servicio: hay que escribirla en cada camino que termina o cancela un servicio. Se usa `updatedAt` (ver el design).
- Ciclo de vida del bucket (reglas de OCI): no sabe cuándo terminó el servicio ni cuándo se eliminó la cuenta.

## Fuera de alcance

La foto de la grúa (#296), las pantallas (#295) y crear el bucket (#299).

## Rollback

La migración solo agrega una tabla. La imagen anterior no la lee y sigue funcionando: las fotos dejan de borrarse y las que quedaron en la lista esperan. Quitar la tabla exige un SQL revisado aparte.
