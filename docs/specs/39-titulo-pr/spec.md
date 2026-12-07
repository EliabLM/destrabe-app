# Spec — 39: CI revisa el título del PR

**Issue:** #39 · **Tipo:** chore (ci)

## Qué cambia

Los PR se fusionan con merge commit y el historial de `main` alimentará versiones y CHANGELOG. Un workflow nuevo falla si el título del PR no sigue Conventional Commits 1.0.0.

La regla vive en `scripts/validar-titulo-pr.mjs` (función `validarTituloPr`, probada con vitest). El workflow `.github/workflows/titulo-pr.yml` solo la invoca: sin `npm ci`, sin build, sin Docker. Corre en `pull_request` (`opened`, `edited`, `synchronize`, `reopened`).

## REQ-TP-001: formato del título

`tipo(ámbito)?!?: descripción`, con tipo en `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `style`, `build`, `ci`, `chore`, `revert`. El ámbito es opcional y el `!` está permitido. La descripción no puede estar vacía.

```gherkin
Escenario: título válido
  Dado el título "feat(app)!: agregar pantalla de pago"
  Entonces la validación pasa
Escenario: título inválido
  Dado un título sin tipo, con tipo desconocido, con mayúscula en el tipo,
       sin espacio tras los dos puntos o sin descripción
  Entonces la validación falla y explica el formato esperado
```

## Fuera de alcance

Validar cada commit (commitlint), versiones y CHANGELOG.
