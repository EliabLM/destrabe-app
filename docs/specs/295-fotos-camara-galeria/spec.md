# Spec — 295: fotos de la solicitud con la cámara o la galería

**Basado en:** `docs/proposals/295-fotos-camara-galeria/proposal.md` · **Capability:** `service-lifecycle` (modificada) · **ADR:** 021, 022, 063, 064

## REQ-PC-001: la API deja el enlace

- `POST /services` ignora `photoUrl` y no lo guarda.
- Ninguna respuesta de servicios (`GET /services`, `GET /services/:id`, `GET /services/nearby`) trae `photoUrl`.
- Los enlaces ya guardados y la columna `Service.photoUrl` no se tocan aquí: #297 los vacía.

```gherkin
Escenario: un cliente con la app vieja manda un enlace
  Cuando crea una solicitud con "photoUrl"
  Entonces responde 201 y la columna queda en NULL
```

## REQ-PC-002: disponibilidad en la app

La pantalla de nueva solicitud y el detalle consultan `GET /api/photos`. Con `available: false`, o si la consulta falla, no muestran ni el aviso ni los botones.

## REQ-PC-003: agregar al crear

- Dos botones, «Tomar foto» y «Galería», con el contador «n de 3». Con 3 fotos desaparecen.
- Antes de agregar se lee: «La verán los operadores cercanos. Evite que salgan personas o la placa.»
- Cada foto se reduce a 1600 px por lado como máximo, en JPEG, antes de enviarla.
- Cada foto tiene una `X` para quitarla antes de enviar.
- La solicitud se crea primero. Con su `id`, cada foto se sube a `POST /services/:id/photos`. Después la app abre el detalle de la solicitud.

## REQ-PC-004: permiso negado

Si el usuario niega la cámara, la pantalla dice «Destrabe no tiene permiso para usar la cámara. Puede enviar la solicitud sin fotos, o activarlo en Ajustes › Destrabe › Cámara.» con el botón «Abrir Ajustes». «Solicitar» sigue habilitado. Los textos de los permisos del sistema (`app.json`) están en español y de usted.

## REQ-PC-005: una foto falla

- Si la solicitud se crea y una foto falla, no se pierde ni se repite la solicitud: la app abre el detalle.
- El detalle muestra la foto como «No se subió» y «N foto(s) no se subió. La solicitud ya está enviada.» con «Reintentar», que vuelve a subir solo las que fallaron.
- Mientras sube, la miniatura dice «Subiendo» y un aviso: «Solicitud enviada. Subiendo N foto(s)…».

```gherkin
Escenario: la segunda foto falla
  Dado que el cliente eligió 2 fotos
  Cuando la solicitud se crea y la subida de la segunda responde 503
  Entonces el detalle muestra 1 foto subida y 1 "No se subió"
  Y al tocar "Reintentar" se sube solo la segunda
  Y POST /services se llamó una sola vez
```

## REQ-PC-006: agregar o quitar en el detalle

- Mientras la solicitud recibe cotizaciones (`PENDING` o `QUOTED`), el detalle del cliente muestra la tarjeta «Fotos» con «n de 3», `X` en cada foto, y los botones de agregar si hay menos de 3.
- Tocar `X` pregunta «¿Quitar esta foto?» («Los operadores ya no la verán. Puede agregar otra mientras reciba cotizaciones.»); «Quitar foto» llama a `DELETE /services/:id/photos/:photoId`.
- Si la solicitud ya no recibe cotizaciones, la tarjeta no tiene `X` ni botones y dice «Quedan fijas mientras el servicio sigue. Si vuelve a recibir cotizaciones, podrá cambiarlas.» Si el servidor responde 409 `PHOTOS_LOCKED`, la app refresca y muestra ese estado.
- Sin fotos y sin cotizaciones abiertas, la tarjeta no aparece.

## REQ-PC-007: el operador ve las fotos

La vista previa del operador (tarjeta de la lista de cercanos) muestra las miniaturas de `photos`. Tocar una abre una vista a pantalla completa, «Foto del cliente · n de m», con deslizar para pasar a la otra y cerrar con la `X`. Las imágenes se piden a `GET /services/:id/photos/:photoId` con la sesión.

## REQ-PC-008: pedir una foto con sesión

Las imágenes se piden con el encabezado `Authorization`. Una foto que no carga muestra un marcador, no rompe la pantalla.
