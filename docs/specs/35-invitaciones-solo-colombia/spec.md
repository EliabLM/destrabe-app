# Spec: invitaciones de operador solo a móviles colombianos (#35)

## Problema

Desde #12 el OTP por SMS solo se envía a móviles colombianos (`^\+573\d{9}$`, `isColombianMobile`). `issueOperatorInvitationSchema` aún acepta cualquier E.164, así que se pueden emitir invitaciones a números que nunca recibirán el código ni podrán entrar.

## Comportamiento esperado

- `POST /api/admin/operator-invitations` solo acepta `phoneNumber` que cumpla `COLOMBIAN_MOBILE_REGEX` (`+573` + 9 dígitos). Cualquier otro valor responde 400 y no crea invitación.
- La validación vive en `issueOperatorInvitationSchema` (`@destrabe/shared`), que la ruta ya usa; no se duplica la regla.
- El canje (`redeem`) no cambia.

## Escenarios

1. Dado `+573001234567`, el esquema lo acepta y la ruta responde 201.
2. Dado `+56912345678` (Chile) o `+14155550123`, el esquema lo rechaza y la ruta responde 400 sin llamar al servicio.
3. Dado `+573 001234567`, `573001234567`, `+572001234567` (fijo) o `+5730012345678` (largo), se rechaza.
4. Los campos extra siguen rechazados (`.strict()`).
