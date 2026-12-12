# Spec — 158: backend sin comentarios

**Issue:** #158 (hijo de #155) · **Tipo:** chore

## Qué cambia

- `backend/src` queda sin comentarios. Había 340 en 46 archivos.
- Las decisiones que solo estaban en un comentario pasan a `docs/adr/`, con su fila en el índice.
- Cada implementación a medias tiene un issue.
- La base de `eslint-suppressions.json` baja.

El backend funciona igual: no cambian el código ni las migraciones.

## REQ-CB-001: zona limpia

```gherkin
Escenario: inventario después de limpiar
  Cuando se pide el inventario de "backend/src"
  Entonces no sale ningún comentario, salvo los que no se pueden borrar sin cambiar código
  Y cada uno de esos tiene su issue
```

## REQ-CB-002: mismo código

```gherkin
Escenario: comprobación
  Cuando se ejecuta "comprobar" contra main
  Entonces todos los archivos tocados tienen el mismo código
  Y no aparece ninguna migración entre los cambios
```

## REQ-CB-003: decisiones de seguridad

Ante la duda, un comentario de seguridad es Decision Record: comparación en tiempo constante, datos que no salen al log, códigos de acceso de la demo, IP del cliente y límites de envío.

## Fuera de alcance

- Las pruebas del backend (#160) y la app (#159).
- Arreglar las implementaciones a medias.
