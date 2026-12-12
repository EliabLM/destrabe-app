# Spec — 204: no dejar datos nuevos en una cuenta que se elimina

**Issue:** #204 · **Tipo:** fix

## Qué falla

`DELETE /api/me` limpia el perfil de operador y la cuenta. Estas escrituras no toman el bloqueo de la cuenta. Si corren mientras corre el borrado, su dato puede quedar en una cuenta ya eliminada:

| Escritura                                                    | Dato que puede quedar                  |
| ------------------------------------------------------------ | -------------------------------------- |
| `POST /api/operator/profile`                                 | placa, foto, ubicación, disponibilidad |
| `PATCH /api/operator/location`                               | ubicación, disponibilidad              |
| `POST /services/:id/quotes`                                  | una cotización y su nota               |

## Comportamiento esperado

- El perfil de operador, la ubicación y la cotización corren antes o después del borrado, con la fila de `User` primero (ADR-026).
- Con la cuenta ya eliminada, las tres responden 409 y no guardan nada. El perfil y la ubicación usan `INVALID_TRANSITION`; la cotización sigue respondiendo `OPERATOR_NOT_AVAILABLE`, porque el borrado apaga la disponibilidad.
- Las escrituras de Better Auth quedan fuera: se tratan en #206.
- Sin migración.

## Escenarios

```gherkin
Escenario: el operador crea su perfil o manda su ubicación mientras se elimina su cuenta
  Cuando las dos peticiones corren a la vez
  Entonces la petición se rechaza
  O el perfil queda limpio y no disponible

Escenario: perfil o ubicación de una cuenta ya eliminada
  Dado un operador que ya eliminó su cuenta
  Cuando llega una de las dos peticiones con su sesión anterior
  Entonces responde 409 y no guarda nada

Escenario: cotización mientras se elimina la cuenta del operador
  Cuando las dos peticiones corren a la vez
  Entonces la cotización se rechaza o queda creada antes del borrado
```
