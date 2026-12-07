# Propuesta — 135: Pago según el Design, con reintentar o cancelar

**Issue:** #135 (DCC-43) · **Spec padre:** #129, historias 39 a 45 · **Rama:** `feature/135-pago`

## Por qué

La pantalla de Pago usa el estilo base, tutea, pone emojis y deja al cliente atascado tras un rechazo: no puede reintentar ni cancelar, aunque el backend ya lo permite (#81). Con el pago pendiente, "Reintentar" abre otro cobro y se puede pagar dos veces.

## Qué cambia

- Pago según el Design (tableros C40 a C46): demostración, MercadoPago, verificando, confirmado, rechazado, sigue pendiente y no se pudo iniciar.
- Tras un rechazo: "Reintentar el pago" o "Cancelar servicio", con confirmación.
- Pendiente: "Consultar de nuevo", sin iniciar otro cobro.

## Fuera de alcance

Pasarela real en producción (#27). Sin cambios de backend ni dependencias nuevas.

## Rollback

Revertir el PR. Sin migración.
