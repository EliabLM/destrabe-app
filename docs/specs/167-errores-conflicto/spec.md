# Spec — 167: unificar los errores de conflicto

**Issue:** #167 · **Tipo:** chore

## Qué cambia

`ConflictError` traía fijo el código `INVALID_TRANSITION`, así que cada conflicto nuevo copió su forma. Además, algunas rutas escribían el 409 a mano y el webhook de pagos repetía el trabajo de `errorHandler`.

## REQ-167-001: una sola clase base

Los errores 409 propios del backend extienden `ConflictError`, que recibe el código y, si hace falta, datos extra para el cuerpo.

```gherkin
Escenario: código propio
  Entonces cada conflicto es instancia de ConflictError con status 409 y su código
Escenario: código por defecto
  Cuando se crea un ConflictError solo con mensaje
  Entonces su código es INVALID_TRANSITION
```

## REQ-167-002: un solo lugar escribe la respuesta

Las rutas lanzan el conflicto y `errorHandler` lo responde. Estados, códigos y mensajes no cambian.

```gherkin
Escenario: la cotización cambió
  Cuando errorHandler recibe un QuoteChangedError
  Entonces responde 409 con error, code y amount
```

## REQ-167-003: el webhook usa errorHandler

```gherkin
Escenario: respuestas actuales
  Entonces un 401, 404 o 400 de la pasarela conserva su estado y su mensaje
  Y un 401 de la pasarela responde code UNAUTHORIZED, también si traía INVALID_SIGNATURE
Escenario: un 5xx de la pasarela
  Entonces responde el mensaje genérico de ADR-019 con requestId y queda en el log
```

El último escenario cambia la rama de `MercadoPagoError`, que ninguna parte del código lanza hoy.
