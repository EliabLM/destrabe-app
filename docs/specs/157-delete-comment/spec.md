# Spec — 157: skill /delete-comment, estrenada en shared

**Issue:** #157 (hijo de #155) · **Tipo:** chore

## Qué cambia

- La skill `/delete-comment [carpeta]` vive en `.claude/skills/delete-comment/`. Clasifica cada comentario de una zona, lo borra, abre los issues de las excusas, pasa las decisiones a un ADR y baja la base.
- Trae cuatro comandos: `inventario`, `borrar`, `comprobar` y `resumen`.
- `docs/adr/README.md` es el índice de ADR por zona. `AGENTS.md` pide leerlo antes de cambiar código.
- `shared` queda sin comentarios y la base baja de 1.010 a 956.

La app y el backend funcionan igual. `shared` solo pierde comentarios.

## REQ-DC-001: zona

```gherkin
Escenario: con carpeta
  Cuando se pide el inventario de "shared"
  Entonces solo salen comentarios de "shared"
Escenario: sin carpeta
  Entonces salen los de todo el repo
Escenario: carpeta que no existe o sin código
  Entonces el comando falla y lo dice
Escenario: lo que no se toca
  Entonces no salen migraciones, código generado ni directivas permitidas
```

El inventario dice cuántos comentarios hay y cuántas líneas se irían.

## REQ-DC-002: borrar

```gherkin
Escenario: falta clasificar
  Dado un comentario sin categoría, una excusa sin issue o una decisión sin ADR
  Entonces no se borra nada
Escenario: comentarios clasificados
  Entonces se borran, también los de JSX, y las directivas quedan
Escenario: único contenido de un catch vacío
  Entonces el comentario se queda y necesita un issue
Escenario: borrar cambiaría el código
  Entonces el archivo queda como estaba y el comando falla
```

## REQ-DC-003: código idéntico

Compara cada archivo tocado, sin comentarios, con el de `main`. Cuenta también los tipos, que desaparecen al compilar.

```gherkin
Escenario: solo se quitaron comentarios
  Entonces pasa, aunque Prettier haya acomodado el formato
Escenario: cambia una línea de código, un tipo o una directiva
  Entonces falla y nombra el archivo
Escenario: aparece, desaparece o cambia un archivo que no es código, ADR ni la base
  Entonces falla (por ejemplo, una migración)
```

## REQ-DC-004: resumen para el PR

Cantidad por categoría, issues abiertos, ADR creados o ampliados, comentarios que quedan y líneas borradas. Falla si un ADR citado no existe o no está en el índice.

## Fuera de alcance

- Limpiar `backend`, `app` y `scripts` (#158, #159 y #160).
- Arreglar las implementaciones a medias.
