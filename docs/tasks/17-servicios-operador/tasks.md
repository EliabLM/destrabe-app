# 17 — Tareas y trazabilidad

- [x] Proposal, spec y diseño.
- [x] RED→GREEN shared: `operatorServices.schema.test.ts` (query estricta, estados, envelope sin campos extra). REQ-OS-002, REQ-OS-004.
- [x] RED→GREEN backend: `operator.services.routes.test.ts`, acceso y aislamiento (401, 403, sin perfil, filtro por perfil de la sesión). REQ-OS-001, REQ-OS-003.
- [x] RED→GREEN backend: paginación, filtro por estado y forma del elemento. REQ-OS-004, REQ-OS-005.
- [x] Prueba sobre Postgres en CI: `db/operator.services.test.ts` (A ve su ACTIVE y B no; filtro; páginas).
- [x] `npm test`, lint, format:check y build; actualizar la matriz de `docs/testing/estrategia.md`.
- [ ] PR con `Closes #17` y evidencia RED → GREEN. Sin merge.
