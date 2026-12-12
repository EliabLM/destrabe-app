# ADR-021: el operador ve datos aproximados hasta que le asignan el servicio

**Fecha:** 16 de noviembre de 2026 (#9; #16 y #17 la amplían)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/serviceAccess.ts`, `GET /services/nearby`, `GET /services/:id` y `GET /api/operator/services`

## Contexto

Cualquier operador podía leer la ubicación exacta, la foto y los datos de un cliente que no iba a atender.

## Decisión

- **Operador no asignado:** solo ve servicios abiertos a cotización y en vista previa. Las coordenadas van con 3 decimales, unos 110 metros, suficientes para cotizar. No ve foto, direcciones, pago ni datos del cliente.
- **Operador asignado:** ve el detalle y el pago, y es el único operador que puede cambiar el estado. En su lista recibe además el nombre y el teléfono del cliente, sin ids ni otros datos.

## Consecuencias

- `toOperatorPreview` es una lista de campos permitidos. Un campo nuevo del servicio queda oculto hasta que alguien lo agregue ahí.
- `GET /api/operator/services` también elige sus campos uno por uno.
- La app valida la respuesta de esa lista con un esquema estricto (`listOperatorServicesResponseSchema`). Un campo nuevo haría fallar las versiones ya instaladas. Por eso la pestaña Activo toma la comisión y el neto de `GET /services/:id`.
