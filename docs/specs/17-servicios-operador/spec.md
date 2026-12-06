# 17 — Spec: servicios asignados al operador

## ADDED: GET /api/operator/services (OPERATOR)

- REQ-OS-001 — `requireAuth` → 401 `UNAUTHORIZED` sin sesión; `requireRole(OPERATOR)` → 403 `FORBIDDEN` para CLIENT y ADMIN.
- REQ-OS-002 — Query estricta (shared): `status` opcional, `ACTIVE` o `COMPLETED`; `limit` y `cursor` con las mismas reglas de `GET /services` (1 a 100, default 20; cursor base64url opaco). Otro parámetro (p. ej. `operatorProfileId`), un estado distinto o un cursor malformado → 400 `VALIDATION_ERROR`.
- REQ-OS-003 — La identidad sale solo de la sesión: se listan los servicios con `assignedOperatorProfileId` igual al `OperatorProfile` del usuario. Sin perfil → 200 `{ "items": [], "nextCursor": null }`. Con `status`, solo ese estado; sin `status`, todos los asignados (historial).
- REQ-OS-004 — 200 `{ items: OperatorServiceItem[], nextCursor: string|null }`. Campos: `id`, `type`, `status`, `originLat`, `originLng`, `originAddress`, `destLat`, `destLng`, `destAddress`, `description`, `createdAt`, `client: { name, phoneNumber }`, `payment: { status, amount } | null`. Opcionales en `null`, fechas ISO UTC. Sin `clientProfileId`, ids de usuario ni otros datos del cliente.
- REQ-OS-005 — Orden `(createdAt DESC, id DESC)` y cursor de la última fila visible, como `GET /services`. El cursor solo indica posición: con un cursor ajeno el filtro del operador de la sesión sigue aplicado.
- REQ-OS-006 — El endpoint va detrás del flag `serviciosOperador` (`requireFeature`, después de `requireAuth` y `requireRole`). Con el flag apagado para el usuario → 404 `NOT_FOUND`, sin consultar la base. Sin sesión sigue 401 y con otro rol 403.

## Escenarios

1. El operador A ve su servicio ACTIVE; el operador B no lo ve.
2. Un cliente recibe 403; sin sesión, 401.
3. Con `limit=1` y dos servicios asignados, la primera página trae uno y `nextCursor`; la segunda, el otro y `nextCursor: null`.
4. `?status=COMPLETED` devuelve solo los COMPLETED; `?status=PENDING` → 400.
5. Operador sin perfil: 200 con página vacía.
6. Operador con el flag `serviciosOperador` apagado: 404 `NOT_FOUND`; con el flag encendido, 200.
