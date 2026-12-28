# Spec — 296: foto de la grúa

**Basado en:** `docs/proposals/296-foto-grua/proposal.md` · **Capability:** `operator-profile` (modificada) · **ADR:** 021, 022, 026, 063, 064

## REQ-FG-001: subir, cambiar y quitar

- `PUT /api/operator/photo`, cuerpo binario de la imagen. Solo el operador con perfil. Responde 200 con `{ hasPhoto: true, photoVersion }`.
- `DELETE /api/operator/photo` responde 204, también sin foto.
- Mismas reglas de imagen que las de la solicitud (REQ-PH-003): JPEG, PNG o WebP según el contenido, 5 MB, 64 MP, copia nueva de 1600 px en JPEG sin EXIF. Mismo límite de subidas por hora.
- Sin bucket: 503 `PHOTOS_UNAVAILABLE`. Un cliente recibe 403.
- Al cambiarla o quitarla, el archivo anterior se borra del bucket; si el borrado falla, queda en `PhotoDeletion` y se reintenta.

```gherkin
Escenario: cambiar la foto
  Dado un operador con foto
  Cuando sube otra
  Entonces el bucket tiene solo la nueva
```

## REQ-FG-002: quién la ve

`GET /api/operators/:operatorId/photo` entrega la imagen (`image/jpeg`, `Cache-Control: private, no-cache`, `ETag`) a:

| Quién                                | Cuándo                                                                                               |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| El operador dueño y el administrador | Siempre                                                                                              |
| Un cliente                           | Si tiene una cotización de ese operador en una solicitud suya, o un servicio asignado a ese operador |

Los demás, un operador sin foto o inexistente y un servidor sin bucket reciben 404.

## REQ-FG-003: vistas

- `GET /services/:id/quotes` (cliente o administrador) trae en cada `operator` `hasPhoto` y `photoVersion`; la cotización ya trae `operatorProfileId`.
- El `operator` de `GET /services/:id` del cliente trae `id`, `hasPhoto` y `photoVersion`, antes y después del pago. El nombre y la placa siguen esperando el pago.
- `photoVersion` es el uuid de la foto (nulo sin foto) y va en la URL de la imagen para que el teléfono no muestre la anterior.
- `GET /api/me` trae `operatorProfile.hasPhoto` y `photoVersion`, y ya no `photoUrl` ni `photoKey`.
- Sin bucket, `hasPhoto` es `false`.

## REQ-FG-004: el enlace sale

`POST /api/operator/profile` ignora `photoUrl`. Ninguna respuesta del perfil (`POST` y `PATCH /api/operator/profile`, `PATCH /api/operator/location`, `GET /api/me`) devuelve `photoUrl` ni `photoKey`.

## REQ-FG-005: cuenta eliminada y limpieza

- Eliminar la cuenta del operador borra su foto del bucket (por `PhotoDeletion`).
- El barrido de archivos sin registro (ADR-064) también revisa `operator-photos/`.

## REQ-FG-006: la app

- Cuenta del operador: fila «Foto de la grúa» (subtítulo «Sin foto» o «Con foto») que abre la pantalla «Foto de la grúa» con texto de uso, «Opcional. Sin foto, su cotización se ve completa.», «Tomar foto» y «Galería» (con foto: «Cambiar» y «Quitar», con confirmación «¿Quitar la foto de la grúa?»).
- Crear el perfil: sección «Foto de la grúa (opcional)» con el mismo texto; la foto se sube después de crear el perfil y, si falla, el perfil queda creado y el operador la agrega en Cuenta. El campo del enlace desaparece.
- Cotización del cliente: miniatura de la grúa a la izquierda del precio; sin foto, igual que hoy.
- Servicio activo: foto grande de la grúa sobre el nombre.
- Sin bucket (`GET /api/photos` con `available: false`) no se muestra nada de esto. Una foto que no carga muestra un marcador.
