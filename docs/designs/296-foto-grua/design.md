# Design — 296: foto de la grúa

**Spec:** `docs/specs/296-foto-grua/spec.md`. Design visual: «Destrabe · Sistema de diseño y app», filas #296 (C150, C151, O100 a O104, O82).

## D1 — Datos

`OperatorProfile.photoKey String?` (migración aditiva). La clave es `operator-photos/<perfil>/<uuid>.jpg`; un archivo nuevo por cambio, así el `ETag` (el uuid) cambia y el teléfono no ve la foto vieja. `photoUrl` queda sin uso hasta #297.

## D2 — Backend

- `lib/photoStorage.ts`: `OPERATOR_PHOTO_PREFIX`.
- `services/operatorPhoto.ts`: `setOperatorPhoto` (reencoda, sube, en una transacción bloquea la cuenta y el perfil, guarda la clave y pone la anterior en `PhotoDeletion`; si la transacción falla, borra el archivo nuevo), `removeOperatorPhoto`, `findVisibleOperatorPhoto` (permiso por consulta).
- `services/photoCleanup.ts`: `queueOperatorPhoto` para el borrado de cuenta; el barrido de huérfanos recorre los dos prefijos, cada uno con su tabla de registro y su propio tope.
- Rutas en `photos.routes.ts`. `toOperatorProfileView` oculta `photoUrl` y `photoKey` y agrega `hasPhoto`.

## D3 — App

- `lib/apiPhotos.ts`: `uploadOperatorPhoto`, `deleteOperatorPhoto`, `operatorPhotoSource(id)`.
- `components/photos/OperatorPhoto.tsx`: imagen con sesión, cuadrada o ancha, con marcador si falla; devuelve nada si `hasPhoto` es falso.
- `components/photos/OperatorPhotoEditor.tsx`: vista previa, botones y confirmación; la usan la pantalla de Cuenta y el perfil.
- `OperatorPhotoScreen` en `OperatorAccountStack`; fila en `AccountScreen`.

## Pruebas

- API con base y bucket falso (`db/operatorPhoto.lifecycle.test.ts`): cada fila de permisos, reemplazo y borrado en el bucket, imagen inválida, sin bucket, enlace ignorado, vistas y cuenta eliminada.
- Pantallas con la red simulada (ADR-039): cotización con y sin foto, servicio activo, Cuenta, crear perfil con foto y con fallo.
