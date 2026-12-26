# Design — 251: pantalla de administrador para las devoluciones

**Spec:** `docs/specs/251-pantalla-admin-devoluciones/spec.md`. Solo cambia la app.

## D1 — Navegación

`AdminStack` con `AdminHome` y `RefundCase`. El detalle recibe el caso completo como parámetro, porque la API no tiene una ruta por caso. Al volver, `AdminHome` pide las listas otra vez.

## D2 — Listas

Un paginador por estado (`createServicesPager`, que pasa a aceptar cualquier lista con `id`). Pendientes se pide siempre, por la cantidad; Hechas, al elegirla. Las páginas son de 100, el máximo de la API.

## D3 — Plazo

La API calcula `dueDate` con `refundDueDate` de `shared`. La app no repite el cálculo: compara ese día con el de hoy en Colombia, sacado de la hora del servidor (`serverNow`).

## D4 — Módulos

- `lib/apiAdmin.ts`: listar, cerrar e invitar.
- `lib/refundCase.ts`: número corto, motivos, plazo y valor.
- `components/RefundCaseCard.tsx`, `components/CloseRefundSheet.tsx`, `components/InviteOperator.tsx`.
- `screens/admin/AdminHomeScreen.tsx` y `screens/admin/RefundCaseScreen.tsx`. Se borra `AdminScreen.tsx`.
- `ToggleGroup` suma dos aspectos: `strong` (pestañas) y `outline` (filtro).

## D5 — Portapapeles

`expo-clipboard`, porque React Native ya no trae uno. Es un módulo nativo: hace falta un APK nuevo.

## Diferencias con el Design

- El caso no tiene un número corto como "#12". Se usan los últimos 6 caracteres de su `id`, y el detalle muestra el `id` completo, que es el del correo.
- La invitación no "llega" al operador: el backend no la envía. La pantalla muestra el código para copiarlo.
- El detalle agrega el número del caso, la transacción y, si ya se hizo, cuándo y la nota.
