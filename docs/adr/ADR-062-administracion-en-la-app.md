# ADR-062: el administrador gestiona devoluciones e invitaciones en la app

**Fecha:** 25 de diciembre de 2026 (#251)
**Estado:** Aceptado
**Aplica a:** `app/src/navigation/AdminStack.tsx`, `app/src/screens/admin/`, `app/src/components/RefundCaseList.tsx`, `RefundCaseCard.tsx`, `CloseRefundSheet.tsx`, `InviteOperator.tsx` y `LogoutButton.tsx`, y `app/src/lib/apiAdmin.ts`, `refundCase.ts` y `clipboard.ts`

## Contexto

La API ya listaba y cerraba devoluciones (ADR-060) y emitía invitaciones (ADR-028), pero la app mandaba al administrador a un panel que no existe.

## Decisión

- **El detalle usa el caso que trajo la lista.** La API no tiene una ruta para un solo caso. Al cerrar, el detalle pasa a mostrar la respuesta del cierre, y al volver se piden otra vez las listas.
- **El caso se nombra con los últimos 6 caracteres de su `id`.** No hay un número corto en la base. El detalle muestra el `id` completo, que es el que lleva el correo (ADR-056), y apaga las ligaduras de la letra, que dibujan "4x1" como "4×1".
- **La fecha máxima es `dueDate`, que calcula la API** con `refundDueDate`. La app solo la compara con el día de hoy en Colombia según la hora del servidor (`serverNow`): el aviso "Pasó el plazo" sale al día siguiente.
- **La cantidad de pendientes es la de los casos cargados.** Se piden de a 100, el máximo de la API. Si hay más páginas, lleva un "+".
- **Repetir un cierre es seguro**, porque la API responde el caso como quedó la primera vez. Si `closedBy` es otra persona, la pantalla avisa que la nota escrita no se guardó.
- **La invitación se copia; la app no la envía.** El código queda en la memoria de la pantalla, como en ADR-028, y además en el portapapeles si se copia. Cambiar de pestaña lo borra de la pantalla, no del portapapeles.
- **El portapapeles es `expo-clipboard`**, porque React Native ya no trae uno.

## Consecuencias

- `expo-clipboard` es un módulo nativo: la pantalla necesita un APK nuevo.
- Las listas no se actualizan solas. Se piden al abrir, al volver del detalle, al volver de Invitaciones, al elegir Hechas (solo esa lista) o al deslizar hacia abajo (solo la que se ve).
- Dos casos podrían terminar en los mismos 6 caracteres. El `id` completo los distingue.
- La respuesta de la API se valida con el schema estricto de `shared`. Un campo nuevo en la API exige publicar antes la app.
- "Sin pendientes" dice que llega un correo por cada caso nuevo. Eso exige configurar Resend; sin él, el aviso queda en el log (ADR-056).

## Alternativas descartadas

- Un número consecutivo por caso: pide una migración y cambiar el correo.
- Enviar la invitación por SMS desde el backend: cambia la API y cuesta por mensaje.
- Calcular el plazo en la app con `refundDueDate`: repetiría un dato que ya viene en la respuesta.
