# Spec — 160: pruebas del backend y scripts sin comentarios

**Issue:** #160 (hijo de #155) · **Tipo:** chore

## Qué cambia

- `backend/__tests__`, `scripts/` y los archivos de configuración de la raíz quedan sin comentarios. Había 311 en 59 archivos.
- Las decisiones que solo estaban en un comentario pasan a `docs/adr/`, con su fila en el índice.
- Cada implementación a medias tiene un issue.
- La base de `eslint-suppressions.json` baja.

Las pruebas hacen lo mismo: no cambian el código, las migraciones ni las directivas.

## REQ-CP-001: zona limpia

```gherkin
Escenario: inventario después de limpiar
  Cuando se pide el inventario de la zona
  Entonces no sale ningún comentario
```

## REQ-CP-002: mismo código

```gherkin
Escenario: comprobación
  Cuando se ejecuta "comprobar" contra main
  Entonces todos los archivos tocados tienen el mismo código
  Y no aparece ninguna migración entre los cambios
```

## REQ-CP-003: decisiones de seguridad

Ante la duda, un comentario de seguridad es Decision Record: revocación de sesiones, datos que no salen al log, códigos de la demo, IP del cliente y envío de SMS en las pruebas.

## Fuera de alcance

- `shared/` (#157) y `app/` (#159).
- Arreglar las implementaciones a medias.
