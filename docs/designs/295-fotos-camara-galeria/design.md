# Design — 295: fotos de la solicitud con la cámara o la galería

**Spec:** `docs/specs/295-fotos-camara-galeria/spec.md`. Design visual: «Destrabe · Sistema de diseño y app», filas #295 (C140 a C148, O90, O95).

## D1 — Backend y shared

- `createServiceSchema` pierde `photoUrl`; el objeto no es estricto, así que un `photoUrl` de la app vieja se descarta sin error. `serviceListItemSchema` también lo pierde.
- `POST /services` deja de escribirlo; `GET /services` y la vista previa no lo seleccionan; el detalle usa `omit: { photoUrl: true }`; `GET /services/nearby` lo quita del SQL.
- Migración `20261230150000_clear_service_photo_urls`: `UPDATE "Service" SET "photoUrl" = NULL`. Solo datos; la columna se quita en un despliegue posterior.

## D2 — Módulos nativos

`expo-image-picker` (cámara y galería) y `expo-image-manipulator` (reducir a 1600 px y JPEG 0.8). Los textos de permisos van en el plugin de `app.json`. La galería abre el selector del sistema, que no pide permiso; la cámara sí (`requestCameraPermissionsAsync`).

## D3 — App

- `lib/apiPhotos.ts`: `getPhotoConfig`, `uploadServicePhoto` (cuerpo binario, `Content-Type: image/jpeg`), `deleteServicePhoto`, `photoSource(serviceId, photoId)` con la URL y el `Authorization`.
- `lib/pickPhoto.ts`: `takePhoto()` y `pickFromGallery()` devuelven `{ uri } | { denied: true } | null` (cancelado) y reducen la imagen.
- `lib/usePhotoConfig.ts`: consulta una vez al montar; sin respuesta, `available: false`.
- `lib/pendingPhotos.ts`: un almacén en memoria `serviceId → fotos locales (uri, estado)` que une la pantalla de nueva solicitud con el detalle, para que el detalle reintente lo que falló. Se vacía al subir o al salir de la app.
- Componentes: `PhotoNotice`, `PhotoButtons`, `PhotoThumb` (subiendo, fallo, quitar), `PhotoPicker` (nueva solicitud), `ServicePhotosCard` (detalle del cliente), `PhotoStrip` y `PhotoViewer` (operador).
- `NewServiceScreen`: sección «Fotos (opcional)»; sin campo de enlace. Al crear, guarda las fotos locales en `pendingPhotos` y va al detalle, que empieza a subirlas.
- `ServiceDetailScreen`: tarjeta «Fotos» entre la tarjeta del servicio y las cotizaciones.
- `NearbyServicesScreen`: `PhotoStrip` en la tarjeta del operador.
- `PhotoViewer`: `Modal` con `FlatList` horizontal paginada; cada página es un `ScrollView` con zoom por pellizco (iOS). En Android se ve la foto completa, sin pellizco.

## Pruebas

- API con base (`db/services.photoUrl.test.ts`): `photoUrl` ignorado al crear y ausente en las tres vistas; la migración vacía los enlaces.
- Pantallas con la red simulada (ADR-039): crear con fotos y subida; permiso negado; una foto falla y «Reintentar» sin duplicar; agregar y quitar en el detalle; fijas; sin servidor de fotos; vista previa y ampliación del operador. Solo se reemplazan los módulos nativos del selector y del reductor.
