# Design — 133: Mis servicios y Nuevo servicio según el Design

**Spec:** `docs/specs/133-mis-servicios/spec.md`.

## D1 — Sin conexión sin dependencias nuevas

No se añade un detector de red (módulo nativo). «Sin conexión» es una petición sin respuesta (`OFFLINE_MESSAGE`) y la recuperación es un reintento con `usePolling` cada 5 s, solo con la pantalla a la vista. `servicesPager.loadMore` gana `quiet`: el reintento automático deja el aviso puesto mientras pide, para que no parpadee. Si la persona toca «Reintentar» durante uno, se muestra la carga.

Límite: con la lista ya cargada, perder la red se nota al volver a la pantalla, al refrescar o al pedir la página siguiente.

## D2 — Envío sin duplicar

El botón queda deshabilitado con `loading`; además una referencia corta un segundo toque que llegue antes de volver a dibujar.

## D3 — Pin sin SVG

`PointAnnotation` dibuja sus hijos como imagen y en Android un SVG puede salir en blanco (nota de #131). El pin se arma con vistas (un cuadrado girado 45° con tres esquinas redondas) y se ancla por la punta.

## D4 — Diferencias con los tableros

- C21 no dibuja descripción ni foto en Traslado: se conservan, como hoy.
- Los 15 minutos del aviso son el valor por defecto de `SERVICE_TIMEOUT_MINUTES`; si se cambia en el backend, hay que cambiar el texto.

## D5 — Pruebas

Jest en `app/__tests__/screens/`, montando `ClientStack` para ver la navegación, con `fakeApi`.
