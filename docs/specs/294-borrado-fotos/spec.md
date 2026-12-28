# Spec — 294: borrar las fotos a los 90 días y al eliminar la cuenta

**Basado en:** `docs/proposals/294-borrado-fotos/proposal.md` · **Capability:** `service-lifecycle` (modificada) · **ADR:** 022, 026, 041, 064

## REQ-PD-001: plazo de 90 días

- Las fotos de un servicio `COMPLETED` o `CANCELLED` se borran cuando han pasado 90 días o más desde que terminó, se canceló o venció.
- Las de un servicio `PENDING`, `QUOTED`, `AWAITING_PAYMENT` o `ACTIVE` no se borran por plazo, sin importar su antigüedad.
- Una foto borrada deja de verse: `GET /services/:id/photos/:photoId` responde 404 y las vistas ya no la listan. Su archivo sale del bucket.

```gherkin
Escenario: el día 90
  Dado un servicio cancelado con una foto
  Cuando pasan 89 días
  Entonces la foto sigue
  Cuando pasan 90 días
  Entonces la foto no se ve y su archivo ya no está en el bucket
```

## REQ-PD-002: eliminar la cuenta

- Al eliminar la cuenta del cliente, las fotos de todas sus solicitudes dejan de verse en la misma transacción, aunque el bucket falle.
- Sus archivos salen del bucket en la siguiente pasada del proceso.
- Eliminar la cuenta y subir una foto a la vez nunca deja una foto con registro en una cuenta eliminada (ADR-026).

## REQ-PD-003: reintentos

Si el bucket falla al borrar un archivo, este queda pendiente y se vuelve a intentar en cada pasada hasta lograrlo. Un archivo que falla siempre no impide borrar los demás, y un 404 del bucket cuenta como borrado. Dos copias de la API a la vez no se estorban.

```gherkin
Escenario: bucket caído al eliminar la cuenta
  Dada una cuenta con una foto y el bucket caído
  Cuando el cliente elimina su cuenta
  Entonces la foto no se ve
  Y tras una pasada el archivo sigue pendiente
  Cuando el bucket vuelve
  Entonces tras otra pasada el archivo ya no está
```

## REQ-PD-004: archivos sin registro

Un archivo bajo `service-photos/` sin fila en la base y con más de una hora en el bucket se borra. Uno más reciente se deja, porque puede ser una subida en curso. Las demás carpetas del bucket no se tocan.

Si en una pasada hay más de 20 de esos archivos, o más de 3 y más de la mitad de lo listado, no se borra ninguno y queda un error en el log: lo normal es que la base esté vacía o sea de otro entorno.

```gherkin
Escenario: base vacía con el bucket de producción
  Dado un bucket con 5 fotos de hace más de una hora
  Y una base sin ninguna foto
  Cuando corre una pasada
  Entonces no se borra ninguna
  Y el log tiene un error photo_orphan_guard
```

## REQ-PD-005: el proceso

- Corre cada 15 minutos en el proceso de la API, solo con bucket configurado.
- Se detiene al apagar el servidor, antes de cerrar Prisma, y no deja una pasada a medias corriendo.
