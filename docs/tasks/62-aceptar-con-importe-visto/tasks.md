# Tasks — 62: aceptar la cotización con el importe que el cliente vio

**Rama:** `feature/62-aceptar-con-importe-visto`. Cada tarea: commit `test` en rojo, luego `feat` en verde.

- [x] T1 — `acceptQuoteSchema` exige `expectedAmount` (D1, REQ-AI-001).
- [x] T2 — 409 `QUOTE_CHANGED` con `amount` en la transacción (D2, D3, REQ-AI-002).
- [x] T3 — Prueba de BD: importe correcto, importe viejo y carrera con el reemplazo; matriz en `estrategia.md`.
- [x] T4 — App: envía el importe y trata `QUOTE_CHANGED` (D4, REQ-AI-003).
