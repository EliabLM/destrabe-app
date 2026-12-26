# Propuesta — 246: abrir un caso por cada pago tardío o doble

**Issue:** #246 · **Spec padre:** #228 · **Rama:** `feature/246-caso-por-pago-tardio`

## Por qué

Un cobro aprobado que no confirma el servicio queda `REFUND_PENDING` (ADR-051), pero no tiene caso de devolución: el administrador solo lo encuentra con una consulta a la base. Además, hoy el cliente puede eliminar su cuenta mientras se le debe dinero, y con ella se borra el teléfono para acordar la devolución.

## Qué cambia

- Cada cobro que queda por devolver abre su caso en la misma transacción.
- Los cobros marcados antes de esta versión reciben su caso al arrancar. El proceso se puede repetir sin duplicar casos.
- Eliminar la cuenta con una devolución pendiente responde 409 y la app explica por qué.
- El cliente consulta sus casos por la API.
- Migración aditiva: cuatro motivos nuevos en `RefundCaseReason`.

## Alternativas descartadas

- Copiar los cobros anteriores en la migración: corre una sola vez y con la imagen anterior todavía atendiendo. Un cobro que llegue en ese momento, o después de un rollback, quedaría sin caso.
- Un solo motivo para todos los cobros: el administrador no sabría si fue tarde, doble o por otro valor.

## Fuera de alcance

El reporte de que el operador no llegó (#245), la lista y el cierre del administrador (#247), el correo (#248) y las pantallas de devoluciones (#249 a #251). No se llama a Wompi ni se devuelve dinero real.

## Rollback

La imagen anterior no lee los casos por la API. Al borrar una cuenta no revisa devoluciones y no abre casos para los cobros nuevos; al volver a esta versión, el barrido los abre. Los motivos nuevos se quedan en el enum.
