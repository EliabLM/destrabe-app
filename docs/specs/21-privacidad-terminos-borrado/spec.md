# 21 — Spec: privacidad, términos y borrado de cuenta

## ADDED

- REQ-LEG-001 — `docs/legal/aviso-privacidad.md` y `docs/legal/terminos-uso.md` existen, en español. Su primera línea es **"Plantilla genérica; no constituye asesoría legal. Revisar con un abogado antes de uso comercial."** y llevan la versión vigente (`TERMS_VERSION`) y su fecha.
- REQ-LEG-002 — El aviso incluye: responsable y contacto (nombre y correo del responsable), datos tratados (teléfono, ubicación, fotos, datos del vehículo), finalidades, derechos del titular (conocer, actualizar, rectificar, suprimir, revocar), canal y plazos de consultas y reclamos, encargados (SMS, mapas, hosting), retención y vigencia.
- REQ-LEG-003 — `GET /legal/privacidad` y `GET /legal/terminos` responden 200 con HTML sin sesión. El texto se escapa; un documento desconocido da 404.
- REQ-LEG-004 — `User` guarda `termsVersion` y `termsAcceptedAt` (opcionales).
- REQ-LEG-005 — `POST /api/auth/phone-number/verify` para un teléfono sin usuario exige `acceptedTermsVersion` igual a `TERMS_VERSION` en el cuerpo (no se llama `termsVersion` porque Better Auth rechaza un campo del cuerpo que coincide con una columna del usuario); si falta o es otra, responde 400 `TERMS_NOT_ACCEPTED` sin gastar el OTP ni crear usuario. Si pasa, el usuario nuevo queda con `termsVersion` y `termsAcceptedAt`. Un usuario existente que envía la versión vigente la actualiza.
- REQ-LEG-006 — `DELETE /api/me` (con sesión) anonimiza al usuario: `phoneNumber`, `name`, `email`, `image` en `null`, `phoneNumberVerified` falso, `deletedAt` fijado; borra sus sesiones y cuentas de acceso, el OTP pendiente y las invitaciones de operador; en el perfil de operador borra ubicación, foto, cuenta de cobro y placa, y lo deja no disponible. Conserva el `User`, los perfiles, los servicios, las cotizaciones y los pagos.
- REQ-LEG-007 — Tras `DELETE /api/me`: la sesión da 401; el mismo teléfono se puede registrar de nuevo como usuario distinto.
- REQ-LEG-008 — `DELETE /api/me` responde 409 `ACTIVE_SERVICE` si el usuario tiene un servicio ACTIVE (como cliente o como operador asignado) y no cambia nada. Los servicios PENDING o QUOTED del cliente pasan a CANCELLED.
- REQ-LEG-009 — Sin sesión, `DELETE /api/me` da 401.
- REQ-LEG-010 — La app no envía el OTP si la casilla no está marcada (la casilla empieza sin marcar), manda `acceptedTermsVersion` al verificar, y expone los textos (URL pública) y "Eliminar mi cuenta" con confirmación desde la cuenta del cliente y del operador. Tras borrar, limpia la sesión local.

## Escenarios

1. Teléfono nuevo, verify sin `acceptedTermsVersion` → 400 `TERMS_NOT_ACCEPTED`; el mismo OTP vale después con la versión.
2. Teléfono nuevo con versión vigente → usuario con `termsVersion` y `termsAcceptedAt`.
3. Cliente con servicio COMPLETED y pago: `DELETE /api/me` → 204; usuario sin teléfono ni nombre; servicio y pago intactos; el token ya no abre `/api/me`.
4. Un teléfono borrado se registra de nuevo y obtiene otro `id`.
5. Cliente con servicio ACTIVE: 409 y nada cambia.
6. En la app, sin marcar la casilla, "Enviar código" no llama al servidor y muestra el motivo.
