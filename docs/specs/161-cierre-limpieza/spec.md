# 161 — Cerrar la limpieza de comentarios

**Spec:** #155. Solo cambia documentación: el código queda igual.

## Qué cambia

- Se corre el inventario de `/delete-comment` sobre todo el repo. Los comentarios que queden deben tener un issue abierto que los resuelva.
- Se revisan juntos los ADR: un solo texto por decisión, sin contradicciones, todos en el índice.
- Cada afirmación de un ADR se comprueba contra el código. Donde el código no la cumple, se corrige el texto; si además es un fallo para el usuario, se abre un issue.
- El resultado se publica como comentario en #155.

## Escenarios

1. El inventario de todo el repo solo muestra los cinco comentarios que son el único contenido de un `catch` vacío, con issues abiertos (#171 a #174).
2. ADR-003 está una sola vez: la spec técnica enlaza su archivo.
3. Un ADR no afirma que algo pasa siempre, nunca o en un solo lugar si el código tiene una excepción: la nombra.

## Comprobación

`inventario` sobre todo el repo, `npm run lint`, `npm run lint:comentarios` y `npm run format:check`. El CI corre la suite completa.
