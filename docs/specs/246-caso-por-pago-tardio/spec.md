# Spec — 246: abrir un caso por cada pago tardío o doble

**Basado en:** `docs/proposals/246-caso-por-pago-tardio/proposal.md` · **Capability:** `payments` y `account` (modificadas)

## REQ-CT-001: un caso por cobro que no confirma

- Todo intento que pasa a `REFUND_PENDING` abre un caso `PENDING` en la misma transacción, con el valor y la moneda recibidos y el mismo motivo del intento: `DUPLICATE`, `AMOUNT_MISMATCH`, `SERVICE_CHANGED` o `LATE`.
- Hay máximo un caso por intento. Repetir el aviso no abre otro.
- Un cobro que llega con la cuenta del cliente ya eliminada también abre su caso.
- El log registra `refund_case_opened` con ids, valor y motivo, sin datos personales.

## REQ-CT-002: los cobros anteriores

- Al arrancar y en cada barrido, todo intento `REFUND_PENDING` sin caso recibe el suyo, con la fecha en que quedó por devolver.
- Repetir el proceso, o correrlo dos veces a la vez, no duplica casos ni cambia los que existen.

## REQ-CT-003: eliminar la cuenta

- Con un caso `PENDING` de un servicio que pidió la persona, `DELETE /api/me` responde 409 `PENDING_REFUND` y no cambia nada. Vale para cualquier motivo, también las cancelaciones de #243.
- Un cobro por devolver que aún no tiene caso también lo impide.
- Con todos los casos `DONE`, se elimina.
- El operador del servicio no queda bloqueado: a él no se le debe la devolución.
- Si el borrado y el cobro tardío corren a la vez, uno espera al otro: o la cuenta sigue y hay caso, o la cuenta se eliminó antes de que llegara el cobro.

## REQ-CT-004: el cliente ve sus casos

- `GET /api/me/refund-cases` responde `{ items, nextCursor }`, del más reciente al más antiguo, con `limit` (1 a 100, 20 por defecto) y `cursor`.
- Cada caso lleva `id`, `serviceId`, `amount`, `currency`, `reason`, `status`, `createdAt` y `closedAt`. No lleva la nota, quién lo cerró ni la transacción.
- Solo salen los casos de los servicios que pidió la persona de la sesión. Un parámetro de más responde 400 (ADR-013) y sin sesión, 401.

## REQ-CT-005: la app explica el bloqueo

- Si eliminar la cuenta responde 409 `PENDING_REFUND`, la app dice que hay una devolución pendiente y que podrá eliminarla cuando esté hecha. Otro 409 conserva el texto del servicio activo.

```gherkin
Escenario: pago tardío y borrado de la cuenta
  Dado un cliente con un pago aprobado después de la hora límite
  Cuando elimina su cuenta
  Entonces responde 409 PENDING_REFUND y conserva su teléfono
  Pero cuando el caso queda hecho y lo intenta otra vez
  Entonces la cuenta se elimina
```
