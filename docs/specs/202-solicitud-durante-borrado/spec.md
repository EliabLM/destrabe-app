# Spec — 202: no dejar una solicitud con datos en una cuenta que se elimina

**Issue:** #202 · **Tipo:** fix

## Qué falla

`DELETE /api/me` cancela las solicitudes abiertas del cliente y les quita los datos. `POST /services` no toma el bloqueo de la cuenta. Si la solicitud se crea mientras corre el borrado, puede quedar `PENDING`, con su ubicación y su descripción, en una cuenta ya eliminada.

## Comportamiento esperado

- El borrado y la creación de una solicitud de la misma cuenta corren uno detrás del otro.
- `POST /services` responde 409 `INVALID_TRANSITION` si la cuenta ya se eliminó, y no crea nada.
- Si la creación llega primero, el borrado cancela la solicitud y le quita los datos.
- Sin migración.

## Escenarios

```gherkin
Escenario: el cliente crea una solicitud mientras se elimina su cuenta
  Cuando las dos peticiones corren a la vez
  Entonces la creación responde 409 y no hay solicitud nueva
  O la solicitud queda cancelada y sin datos

Escenario: solicitud de una cuenta ya eliminada
  Dado un cliente que ya eliminó su cuenta
  Cuando llega una creación con su sesión anterior
  Entonces responde 409 y no crea nada
```
