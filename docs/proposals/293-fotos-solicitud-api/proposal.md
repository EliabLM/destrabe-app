# Propuesta — 293: guardar y entregar las fotos de una solicitud desde la API

**Issue:** #293 · **Spec padre:** #284 · **Rama:** `feature/293-fotos-solicitud-api`

## Por qué

La solicitud solo acepta un enlace a una foto alojada en otro sitio, y la app no se la muestra a nadie. El operador cotiza sin saber cómo está el vehículo (ADR-063), y Destrabe no controla quién ve la foto ni puede borrarla (ADR-064).

## Qué cambia

- El cliente dueño sube hasta 3 fotos a su solicitud y las quita mientras recibe cotizaciones. Al aceptar una cotización quedan fijas; si la solicitud vuelve a recibir cotizaciones, se pueden cambiar otra vez.
- El backend comprueba que cada archivo sea una imagen, limita su tamaño, la vuelve a codificar en JPEG y así borra la ubicación y los demás datos ocultos.
- Las fotos se guardan en un bucket privado compatible con S3 (OCI). La API las entrega solo a quien puede verlas; los demás reciben 404.
- La vista previa del operador, el detalle del cliente y el del operador asignado traen la lista de fotos.
- Las subidas tienen un límite por usuario y por hora.
- Variables `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` y `S3_SECRET_ACCESS_KEY`, todas o ninguna, como en POS. Sin ellas la API dice que no hay fotos y oculta las que haya.

## Alternativas descartadas

- Enlaces firmados del bucket: siguen sirviendo aunque cambie el permiso (ADR-064).
- Subir con `multipart/form-data`: agrega un analizador de formularios. Basta un cuerpo binario por foto.
- Guardar las fotos en el disco del servidor: lo comparten las demás apps (ADR-064).

## Fuera de alcance

Borrar las fotos a los 90 días, al eliminar la cuenta y los archivos sin registro (#294). Las pantallas (#295). Dejar de recibir `photoUrl` y vaciar los enlaces anteriores (#295 y #297). La foto de la grúa (#296). Crear el bucket (#299).

## Rollback

La migración solo agrega dos tablas. La imagen anterior no las lee y sigue funcionando; las fotos subidas quedan en el bucket sin mostrarse. Quitar las tablas exige un SQL revisado aparte.
