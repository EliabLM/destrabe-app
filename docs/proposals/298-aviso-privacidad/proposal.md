# Propuesta — 298: aviso de privacidad con las fotos y el vehículo

**Issue:** #298 · **Spec padre:** #284 · **Rama:** `feature/298-aviso-privacidad`

## Por qué

Desde #284 la app guarda fotos de la solicitud y de la grúa, el tipo de vehículo y puntos de referencia, y los operadores cercanos los ven antes del pago. El aviso de privacidad no lo dice. El texto definitivo sigue en #223.

## Qué cambia

- El aviso explica qué ve un operador cercano antes del pago (fotos, vehículo y puntos aproximados), que las fotos se borran 90 días después de terminar el servicio y al eliminar la cuenta, los puntos de referencia, la foto de la grúa y que los archivos los guarda un proveedor de almacenamiento.
- `TERMS_VERSION` y los dos documentos pasan a `2026-12-28`.

## Fuera de alcance

El texto jurídico definitivo (#223). Los términos de uso solo cambian de versión.

## Rollback

Solo cambia texto y una constante: se despliega la imagen anterior.
