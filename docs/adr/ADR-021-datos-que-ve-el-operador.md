# ADR-021: el operador ve datos aproximados hasta que se paga la reserva

**Fecha:** 16 de noviembre de 2026 (#9; #16, #17 y #232 la amplían)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/serviceAccess.ts`, `GET /services/nearby`, `GET /services/:id` y `GET /api/operator/services`

## Contexto

Cualquier operador podía leer la ubicación exacta, la foto y los datos de un cliente que no iba a atender.

## Decisión

- **Operador no asignado:** solo ve servicios abiertos a cotización y en vista previa. Las coordenadas van con 3 decimales, unos 110 metros, suficientes para cotizar. No ve foto, direcciones, pago ni datos del cliente.
- **Operador asignado, con la reserva pagada** (pago `CONFIRMED`): ve el detalle y el pago, y es el único operador que puede cambiar el estado. En su lista recibe además el nombre y el teléfono del cliente, sin ids ni otros datos.
- **Operador asignado, sin la reserva pagada** (servicio por confirmar, o cancelado que nunca se pagó): ve lo mismo que un operador no asignado, más el pago con sus importes. No recibe nombre, teléfono, direcciones, foto ni coordenadas exactas, en el detalle ni en la lista. El criterio es el estado del pago, no el del servicio.
- **Cliente (y admin):** el detalle trae `operator`. Antes del pago, solo el tipo de grúa; con el pago confirmado, también nombre, teléfono y placa. El nombre espera porque Better Auth guarda el teléfono como `name` cuando la cuenta se crea por OTP y ninguna ruta del backend lo cambia: antes del pago, `name` sería el teléfono.

## Consecuencias

- `toOperatorPreview` es una lista de campos permitidos. Un campo nuevo del servicio queda oculto hasta que alguien lo agregue ahí.
- `GET /api/operator/services` también elige sus campos uno por uno.
- La app valida la respuesta de esa lista con un esquema estricto (`listOperatorServicesResponseSchema`). Un campo nuevo haría fallar las versiones ya instaladas. Por eso la pestaña Activo toma la comisión y el neto de `GET /services/:id`.
- En la lista del operador los datos ocultos viajan en `null` (`client.name`, `client.phoneNumber`, `originAddress`, `destAddress`) y las coordenadas se redondean. La forma no cambia, así que el esquema estricto sigue valiendo.
- La lista de cotizaciones del cliente (`GET /services/:id/quotes`) trae `truckType` y `rating` de cada operador que cotizó, sin la placa. La placa llega solo en el `operator` del detalle, con el pago confirmado.
