# Propuesta — 295: fotos de la solicitud con la cámara o la galería

**Issue:** #295 · **Spec padre:** #284 · **Rama:** `feature/295-fotos-camara-galeria`

## Por qué

La API de fotos ya existe (#293), pero la app sigue pidiendo un enlace y nadie ve la foto. El cliente no puede mostrar el estado del vehículo y el operador cotiza a ciegas (ADR-063).

## Qué cambia

- Al crear la solicitud, el cliente toma hasta 3 fotos o las elige de la galería. Antes de agregar la primera lee quién las verá.
- El teléfono reduce cada foto antes de enviarla. La solicitud se crea primero y las fotos suben después; si una falla, el detalle ofrece «Reintentar» sin duplicar la solicitud.
- En el detalle, el cliente agrega o quita fotos mientras recibe cotizaciones. Al aceptar una, quedan fijas.
- Si niega el permiso de la cámara, envía la solicitud sin fotos y la app explica cómo activarlo.
- El operador ve las fotos en la vista previa y las amplía.
- Sin bucket en el servidor (`GET /api/photos` con `available: false`) la app no muestra la opción.
- La API deja de recibir y de devolver `photoUrl` de la solicitud, y los enlaces guardados se vacían (aprobado por Eliab en el grill del 27-dic-2026).

## Alternativas descartadas

- Subir las fotos antes de crear la solicitud: una foto que falla impediría pedir la grúa (ADR-064).
- Quitar la columna `Service.photoUrl` ya: la migración no puede borrar en el mismo despliegue que deja de usarla; va en uno posterior.

## Fuera de alcance

Foto de la grúa (#296), borrado a los 90 días (#294), vehículo (#288) y vista previa con mapa y kilómetros (#292).

## Nota de entrega

La cámara y la galería usan `expo-image-picker` y `expo-image-manipulator`, dos módulos nativos: hace falta un APK nuevo. Sin él, el APK de demo actual no trae las pantallas.

## Rollback

La migración solo pone en `NULL` los enlaces que la app nunca mostró. La imagen anterior sigue funcionando.
