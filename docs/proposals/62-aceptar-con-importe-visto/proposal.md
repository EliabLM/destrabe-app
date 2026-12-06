# Propuesta — 62: aceptar la cotización con el importe que el cliente vio

**Issue:** #62 (DCC-27) · **Rama:** `feature/62-aceptar-con-importe-visto` · **Depende de:** #59, #36

## Por qué

Desde #59, re-cotizar reemplaza la cotización del operador. Sin una comprobación, el operador puede subir el precio justo antes de que el cliente acepte y el cliente pagaría un importe que no vio (decisión de Eliab, 18-nov).

## Qué cambia

- `POST /quotes/:id/accept` recibe `expectedAmount` (entero COP, con los límites de `inputBounds.schema.ts`) y lo compara con el importe guardado dentro de la transacción que bloquea el servicio.
- Si difiere: 409 `QUOTE_CHANGED` con `{ amount }` actual y sin pago ni cambio de estado.
- La app envía el importe que mostró y, ante `QUOTE_CHANGED`, refresca las cotizaciones y avisa en español con el precio nuevo.

## Alternativas descartadas

- Comparar fuera de la transacción: deja la ventana entre la lectura y el pago, justo la que se quiere cerrar.
- Versionar la cotización (`version` en `Quote`): exige migración; el importe es lo único que le importa al cliente.

## Fuera de alcance

Avisar al cliente por notificación de que el operador cambió el precio.

## Rollback

Revertir el PR. Sin migración. La app y el backend se despliegan juntos: una app vieja sin `expectedAmount` recibiría 400.
