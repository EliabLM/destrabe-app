# Propuesta — 247: consultar y cerrar devoluciones como administrador

**Issue:** #247 · **Spec padre:** #228 · **Rama:** `feature/247-admin-devoluciones`

## Por qué

Cada devolución ya tiene su caso (ADR-055, ADR-057, ADR-058) y su correo (ADR-056), pero el administrador solo puede verlos con una consulta a la base y no tiene cómo marcarlos como hechos.

## Qué cambia

- El administrador lista los casos pendientes, del más antiguo al más nuevo, y los hechos.
- Cada caso trae lo necesario para devolver el dinero: valor, motivo, fechas, teléfono del cliente, referencia de Wompi y fecha máxima de 3 días hábiles en Colombia.
- Cada caso dice cuántas veces se reportó al operador y cuántas veces reportó el cliente.
- El administrador marca un caso como hecho. Queda quién, cuándo y la nota. No se deshace, y repetirlo no cambia nada.
- Si el caso era del pago que confirmó el servicio, el pago pasa a `REFUNDED`.
- El aviso de cobro por devolver del detalle (`refund`) desaparece cuando la devolución está hecha.

## Alternativas descartadas

- Una sola lista con pendientes y hechas mezcladas: las hechas crecen sin límite y la pantalla (#251) tiene dos listas.
- Una librería de festivos: son 19 reglas fijas y una dependencia más que mantener.

## Fuera de alcance

Las pantallas (#249 a #251) y devolver dinero por la API de Wompi. No se mueve dinero real.

## Rollback

No hay migración. La imagen anterior ignora los casos hechos y ya conoce el estado `REFUNDED`.
