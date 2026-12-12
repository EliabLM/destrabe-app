# Spec — 190: no dejar un servicio activo en una cuenta que se elimina

**Issue:** #190 · **Tipo:** fix

## Qué falla

`DELETE /api/me` cuenta los servicios `ACTIVE` y después cancela los abiertos, sin bloquear filas. Si se acepta una cotización entre los dos pasos, queda un servicio `ACTIVE` de una cuenta eliminada, con sus datos. Pasa igual cuando quien elimina su cuenta es el operador que cotizó. Además, hoy se puede aceptar la cotización de un operador que ya eliminó su cuenta.

## Comportamiento esperado

- El borrado y la aceptación de la misma cuenta corren uno detrás del otro.
- `POST /quotes/:id/accept` responde 409 `INVALID_TRANSITION` si el cliente o el operador de la cotización ya eliminaron su cuenta. No cambia el servicio ni crea el pago.
- Sin migración.

## Escenarios

```gherkin
Escenario: el cliente elimina su cuenta mientras acepta una cotización
  Cuando las dos peticiones corren a la vez
  Entonces el borrado responde 409 y la cuenta queda intacta
  O la cuenta queda eliminada y el servicio cancelado y sin datos

Escenario: el operador elimina su cuenta mientras el cliente acepta su cotización
  Cuando las dos peticiones corren a la vez
  Entonces el borrado responde 409 y la cuenta queda intacta
  O la cuenta queda eliminada y la aceptación responde 409

Escenario: cotización de un operador ya eliminado
  Dado un servicio QUOTED con una cotización de una cuenta eliminada
  Cuando el cliente la acepta
  Entonces responde 409 y el servicio sigue QUOTED sin pago
```
