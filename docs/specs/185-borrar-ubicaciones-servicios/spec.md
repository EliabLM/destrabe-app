# Spec — 185: al eliminar la cuenta, los servicios pierden las ubicaciones

**Issue:** #185 · **Tipo:** fix

## Qué falla

El aviso de privacidad dice que al eliminar la cuenta se quitan las ubicaciones. Los servicios del cliente conservan coordenadas, direcciones, descripción y foto.

## Comportamiento esperado

- `DELETE /api/me` limpia los servicios del cliente, menos uno `ACTIVE`: `originAddress`, `destLat`, `destLng`, `destAddress`, `description` y `photoUrl` quedan en `null`.
- `originLat` y `originLng` son obligatorias en la base: quedan en `0`. No hay migración.
- El estado, el tipo, las fechas, las cotizaciones y los pagos se conservan.
- Las cuentas eliminadas antes de este cambio no se tocan.
- Los servicios que la persona atendió como operador son de otros clientes y no cambian.
- El aviso de privacidad nombra las direcciones, la descripción y la foto de las solicitudes.

Modifica REQ-LEG-006 de `21-privacidad-terminos-borrado`.

## Escenarios

```gherkin
Escenario: cliente con servicios terminados
  Dado un cliente con un servicio COMPLETED con pago y otro PENDING
  Cuando elimina su cuenta
  Entonces ambos quedan sin direcciones, descripción ni foto, con el origen en 0, 0
  Y el PENDING pasa a CANCELLED y el pago no cambia

Escenario: servicio de otro cliente
  Dado un operador que atendió un servicio de otra persona
  Cuando elimina su cuenta
  Entonces ese servicio no cambia

Escenario: cuenta ya eliminada
  Dado una cuenta eliminada cuyos servicios conservan datos
  Cuando se vuelve a pedir su eliminación
  Entonces sus servicios no cambian
```
