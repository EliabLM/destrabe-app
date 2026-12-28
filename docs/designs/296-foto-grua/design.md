# Design — 296: foto de la grúa

**Spec:** `docs/specs/296-foto-grua/spec.md`. Design visual: «Destrabe · Sistema de diseño y app», filas #296 (C150, C151, O100 a O104, O82).

## D1 — Datos

`OperatorProfile.photoKey String?` (migración aditiva). La clave es `operator-photos/<perfil>/<uuid>.jpg`; un archivo nuevo por cambio, así el `ETag` (el uuid) cambia. Las vistas traen además `photoVersion`, ese uuid sin la clave ni la carpeta, y la app lo pone en la URL (`?v=`): el `Image` de Android guarda por URL y no mira el `ETag`. `photoUrl` queda sin uso hasta #297.

## D2 — Backend

- `lib/photoStorage.ts`: `OPERATOR_PHOTO_PREFIX`.
- `services/operatorPhoto.ts`: `setOperatorPhoto` (reencoda, sube, en una transacción bloquea la cuenta y el perfil, guarda la clave y pone la anterior en `PhotoDeletion`; si la transacción falla, borra el archivo nuevo), `removeOperatorPhoto`, `findVisibleOperatorPhoto` (permiso por consulta).
- `services/accountDeletion.ts`: al eliminar la cuenta pone la clave en `PhotoDeletion` en la misma transacción.
- `services/photoCleanup.ts`: el barrido de huérfanos recorre los dos prefijos, cada uno con su tabla de registro y su propio tope; `photo_orphan_guard` registra la carpeta (`prefix`).
- Rutas en `photos.routes.ts`. `toOperatorProfileView` oculta `photoUrl` y `photoKey` y agrega `hasPhoto` y `photoVersion`; lo usan `POST` y `PATCH /api/operator/profile`, `PATCH /api/operator/location` y `GET /api/me`.

## D3 — App

- `lib/apiPhotos.ts`: `uploadOperatorPhoto` (devuelve `photoVersion`), `deleteOperatorPhoto`, `operatorPhotoSource(id, versión)`.
- `lib/usePhotoConfig.ts`: `usePhotoConfigState` distingue cargando, fallo (con `retry`), no disponible y listo.
- `components/photos/OperatorPhoto.tsx`: imagen con sesión y versión en la URL, con marcador si falla; el marcador se reinicia al cambiar de operador o de versión. Quien la usa decide si mostrarla según `hasPhoto`.
- `PhotoAdder` (de #295) pone los botones «Tomar foto» y «Galería». `screens/operator/OperatorPhotoScreen.tsx` hace la vista previa, «Cambiar», «Quitar» con confirmación y el error con «Reintentar» si falla la consulta de fotos; el perfil nuevo (`OperatorProfileScreen`) elige la foto en local y la sube después de crear el perfil.
- `OperatorPhotoScreen` en `OperatorAccountStack`; fila en `AccountScreen`.

## Pruebas

- API con base y bucket falso (`db/operatorPhoto.lifecycle.test.ts`): cada fila de permisos, reemplazo y borrado en el bucket, imagen inválida, sin bucket, enlace ignorado, vistas y cuenta eliminada.
- Pantallas con la red simulada (ADR-039): cotización con y sin foto, servicio activo, Cuenta, crear perfil con foto y con fallo.
