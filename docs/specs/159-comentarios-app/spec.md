# Spec — 159: app sin comentarios

**Issue:** #159 (hijo de #155) · **Tipo:** chore

## Qué cambia

- `app`, con sus pruebas, queda sin comentarios, salvo 5. Había 305 en 101 archivos.
- Las decisiones que solo estaban en un comentario pasan a `docs/adr/`, con su fila en el índice.
- Cada implementación a medias tiene un issue.
- La base de `eslint-suppressions.json` baja.

La app funciona igual: no cambia el código.

## REQ-CA-001: zona limpia

```gherkin
Escenario: inventario después de limpiar
  Cuando se pide el inventario de "app"
  Entonces solo salen los 5 comentarios que son lo único que hay en un catch
  Y cada uno tiene su issue (#171, #172, #173 y #174)
```

## REQ-CA-002: mismo código

```gherkin
Escenario: comprobación
  Cuando se ejecuta "comprobar" contra main
  Entonces todos los archivos tocados tienen el mismo código
```

## REQ-CA-003: decisiones de seguridad

Ante la duda, un comentario de seguridad es Decision Record: la sesión guardada, el token de la invitación y la aceptación de los términos.

## Fuera de alcance

- El backend (#158), sus pruebas y los scripts (#160).
- Arreglar las implementaciones a medias.
