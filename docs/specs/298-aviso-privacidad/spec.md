# Spec — 298: aviso de privacidad con las fotos y el vehículo

**Basado en:** `docs/proposals/298-aviso-privacidad/proposal.md` · **Capability:** `legal-texts` (modificada) · **ADR:** 021, 027, 063, 064

## REQ-LEG-298: qué dice el aviso

- **Operadores cercanos.** Antes del pago de la reserva, los operadores cercanos que cargan ese tipo de vehículo ven las fotos de la solicitud, el vehículo (tipo, marca y línea) y los puntos de origen y destino aproximados, a unos 110 metros. No ven direcciones, nombre ni teléfono (ADR-021).
- **Fotos.** Se borran 90 días después de que el servicio termina, se cancela o vence, y al eliminar la cuenta (ADR-064).
- **Puntos de referencia.** Las indicaciones que el cliente escribe para ubicar el origen o el destino.
- **Foto de la grúa.** Opcional. La ven el operador, y el cliente con una cotización o un servicio de ese operador. Se borra al cambiarla, quitarla o eliminar la cuenta.
- **Almacenamiento.** Los archivos los guarda un proveedor de almacenamiento, entre los encargados del apartado 6.
- Los textos siguen de usted.

## REQ-LEG-299: versión

`TERMS_VERSION` y los dos documentos llevan `2026-12-28`. Siguen marcados como borrador.

## Aceptar de nuevo

El mecanismo actual (ADR-027) exige la versión solo al registrar un teléfono nuevo. Quien ya tiene cuenta no vuelve a aceptar; no se cambia el mecanismo.

## Escenarios

```gherkin
Escenario: leer qué ven los operadores
  Cuando alguien abre /legal/privacidad sin sesión
  Entonces lee que los operadores cercanos ven fotos, vehículo y puntos aproximados antes del pago

Escenario: app instalada con la versión anterior
  Cuando registra un teléfono nuevo
  Entonces recibe 400 TERMS_NOT_ACCEPTED hasta actualizar la app (ADR-027)

Escenario: persona con cuenta
  Cuando abre la app
  Entonces no se le pide aceptar de nuevo
```
