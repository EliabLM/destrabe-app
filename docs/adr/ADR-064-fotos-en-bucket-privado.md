# ADR-064: las fotos van en un bucket privado y las entrega la API

**Fecha:** 27 de diciembre de 2026 (#284)
**Estado:** Aceptado, pendiente de implementar en #284
**Aplica a:** las fotos de la solicitud y la foto de la grúa

## Contexto

La app pedía un enlace a una foto alojada en otro sitio. Destrabe no controlaba quién la veía ni podía borrarla.

## Decisión

- **Las fotos se guardan en un bucket privado de OCI, propio de Destrabe.** La API las entrega con sesión y permiso; sin permiso responde 404 (ADR-022).
- **El backend vuelve a codificar cada imagen.** Así comprueba que lo es y borra los datos ocultos, como la ubicación. No confía en lo que envía el teléfono.
- **Primero se crea la solicitud y después suben las fotos.** Una foto que falla no impide pedir la grúa.
- **Las fotos de una solicitud se borran 90 días después de que termina, se cancela o vence**, y al eliminar la cuenta. Ese plazo deja margen para un reclamo.
- **Sin bucket configurado, la app oculta las fotos** y lo demás funciona.

## Consecuencias

- Cada foto pasa por el backend, que gasta memoria y red al recibirla y al entregarla.
- Borrar en el bucket y en la base no es una sola operación: un proceso reintenta lo que quede pendiente.

## Alternativas descartadas

- Bucket público: cualquiera con el enlace vería la foto.
- Enlaces firmados del proveedor: siguen sirviendo hasta que vencen, aunque el permiso cambie.
- Disco del servidor: ocupa el espacio que comparten las demás apps.
