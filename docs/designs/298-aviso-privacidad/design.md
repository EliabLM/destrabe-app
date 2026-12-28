# Design — 298: aviso de privacidad con las fotos y el vehículo

**Spec:** `docs/specs/298-aviso-privacidad/spec.md`.

- `docs/legal/aviso-privacidad.md`: se amplían los apartados 2 (datos), 3 (finalidades), 4 (supresión), 6 (encargados) y 7 (conservación). Sin apartados nuevos.
- `docs/legal/terminos-uso.md`: solo la línea de versión y vigencia.
- `shared/src/legal.ts`: `TERMS_VERSION = '2026-12-28'`. La app y el backend la leen de ahí; no hay otro cambio de código.
- ADR-027: se anota que subir la versión no obliga a quien ya tiene cuenta.

## Pruebas

`backend/__tests__/legal.docs.test.ts` lee los documentos y comprueba cada frase de REQ-LEG-298 y la versión.
