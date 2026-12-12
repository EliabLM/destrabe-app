---
name: delete-comment
description: Limpia los comentarios del código de una carpeta o de todo el repo. Clasifica cada uno, lo borra, abre los issues de las excusas, pasa las decisiones a un ADR y baja la base de comentarios. Usar cuando se pida "/delete-comment", limpiar o borrar comentarios, o al tomar un ticket de limpieza de comentarios.
argument-hint: '[carpeta...] (sin carpeta, todo el repo)'
---

# /delete-comment

Zona: `$ARGUMENTS`. Si está vacía, es todo el repo.

El PR que sale de aquí solo borra comentarios, agrega documentación y baja la base. El código queda **idéntico**, y hay un comando que lo demuestra.

```bash
S=.claude/skills/delete-comment/scripts/comentarios.mjs   # desde la raíz, con npm ci hecho
node $S inventario <zona>
```

## Categorías

| Categoría           | Qué es                                                     | Destino |
| ------------------- | ---------------------------------------------------------- | ------- |
| **Tautology**       | Repite lo que ya dicen el código, su prueba o un documento | Ninguno |
| **Stale**           | Habla de código que ya no existe o que cambió              | Ninguno |
| **Excuse**          | Justifica algo a medias                                    | Issue   |
| **Decision Record** | Da un porqué que no se deduce del código                   | ADR     |

Ejemplos de este repo:

- **Tautology:** `/** Centro por defecto de los mapas: Cartagena de Indias. */` sobre `DEFAULT_CENTER`. También `// ─── Enums ───`, y `(DCC-03)` o `(cambio-006 / REQ-002)` solos: esa referencia ya está en git.
- **Tautology, por su prueba:** "Rechaza el valor vacío, que `z.coerce.number()` convertiría en 0". Parece una decisión, pero una prueba ya envía `lat: ''` y exige el rechazo.
- **Stale:** "Regex en vez de `new URL()`, que lanza en React Native 0.74". La app usa 0.88 y ahí no lanza. También "Payload de `POST /api/auth/phone/send-otp`": la ruta es `/phone-number/send-otp`.
- **Excuse:** `catch { // errors are the caller's responsibility }`, que se traga el error sin avisar a quien llama.
- **Decision Record:** "El OTP por SMS solo se envía a estos números (Plivo cobra mucho más en otras rutas)" → ADR-009.

Casos dudosos:

- **¿Decisión o detalle?** Pregunte si alguien, sin el comentario, podría deshacer el porqué de buena fe y sin que una prueba falle. Si sí, es Decision Record.
- **¿Excusa o límite aceptado?** Si alguien decidió vivir con el límite y hay registro (spec, propuesta, issue), es Decision Record. Si solo quedó pendiente, es Excuse.
- **¿Stale?** Márquelo solo después de comprobarlo en el código o en la versión instalada.
- **Mezcla varias:** gana la que deja algo por hacer (Excuse, Decision Record, Stale, Tautology, en ese orden) y `destino` lleva el issue y el ADR.
- **Un número de issue** no cambia la categoría: lea lo que dice el resto.

## Pasos

1. **Inventario.** Trabaje en una rama `chore/` al día con `main`. El comando de arriba escribe `.cache/delete-comment.json`, con un objeto por comentario. Si pasan de unos 150, haga el proceso por subcarpetas, cada una con su `--lista`.
2. **Clasificar.** Lea cada comentario junto al código que acompaña y llene `categoria`. Listo cuando ninguno está vacío.
3. **Decisiones.** Junte los comentarios que hablan de lo mismo: un ADR por decisión. Antes de crear uno, busque si ya está escrita en `docs/adr/README.md`, en `GLOSSARY.md` si existe y con `grep -ri "<tema>" docs/adr docs/architecture`. Si está completa, use ese ADR; si le falta algo, amplíelo. Si es nueva, siga "Agregar uno" del índice. Saque la fecha, el contexto y las alternativas de `docs/proposals/`, `docs/designs/` o `git log -S`, sin inventarlos. Ponga `"ADR-NNN"` en `destino`.
4. **Excusas.** Un issue por causa. Antes de crear uno, busque abiertos y cerrados: `gh issue list --state all --search "<tema>"`. Use la plantilla de `docs/agents/issue-tracker.md`, con `backlog` y `prioridad:baja`; si el usuario ya sufre la falla, `prioridad:media` sin `backlog`. Nombre el spec de origen en el texto, sin hacerlo hijo suyo. Ponga `"#N"` en `destino`.
5. **Los que se quedan.** El inventario marca `"queda": true` en el único contenido de un `catch` vacío. Siguen en el código y en la base hasta que su issue los resuelva, así que también llevan `"#N"`.
6. **Borrar.** `node $S borrar`. Si falta algo por clasificar no borra nada, y si al borrar cambia el código deja ese archivo como estaba y dice qué hacer.
7. **Bajar la base.** `npm run lint:bajar-base`.
8. **Comprobar.** Deben pasar `node $S comprobar`, `npm run lint`, `npm run lint:comentarios`, `npm run format:check` y las pruebas de la zona. `comprobar` compara con `origin/main` y rechaza cualquier otro archivo tocado: una migración, por ejemplo. Si el PR trae además otro trabajo, pásele la zona.
9. **PR.** Pegue la salida de `node $S resumen` y la de `comprobar`. Diga qué encontró en Stale y por qué lo dio por viejo.
