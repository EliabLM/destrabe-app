# Spec — 206: no dejar datos de Better Auth en una cuenta que se elimina

**Issue:** #206 · **Tipo:** fix

## Qué falla

Better Auth escribe en la cuenta fuera del bloqueo de ADR-026. Si una de estas escrituras corre a la vez que `DELETE /api/me`, el dato queda en la cuenta ya eliminada:

| Escritura                                                    | Dato que queda         |
| ------------------------------------------------------------ | ---------------------- |
| `POST /api/auth/update-user`                                 | nombre, imagen         |
| `POST /api/auth/phone-number/verify` con `updatePhoneNumber` | teléfono               |
| Sesión nueva de un ingreso                                   | sesión con IP y agente |

## Comportamiento esperado

- La app no cambia el nombre ni el teléfono por Better Auth: `update-user` responde 404 y `updatePhoneNumber` responde 400 `PHONE_CHANGE_NOT_ALLOWED`.
- Una sesión creada para una cuenta eliminada se borra al crearse.
- El ingreso normal no cambia.
- Sin migración.

## Escenarios

```gherkin
Escenario: cambiar nombre o teléfono, o ingresar, mientras se elimina la cuenta
  Cuando las dos peticiones corren a la vez
  Entonces la cuenta eliminada queda sin nombre, imagen, teléfono ni sesiones

Escenario: cambiar el teléfono
  Cuando llega una verificación con updatePhoneNumber
  Entonces responde 400 y el teléfono no cambia
```
