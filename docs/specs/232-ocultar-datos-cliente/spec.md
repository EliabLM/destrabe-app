# Spec — 232: ocultar los datos del cliente al operador hasta que se pague la reserva

**Basado en:** `docs/proposals/232-ocultar-datos-cliente/proposal.md` · **Capabilities:** `operator-service-access` y `client-service-view` (modificadas)

## REQ-OD-001: el detalle del operador sin pago confirmado

`GET /services/:id` de un operador asignado con el pago sin confirmar (sin pago, `PENDING`, `FAILED`) responde la vista aproximada: `id`, `type`, `status`, `description`, coordenadas con 3 decimales, `expiresAt`, `createdAt`, `updatedAt` y `payment` (`id`, `status`, `amount`, `commission`, `operatorAmount`). No trae `client`, `clientProfileId`, `photoUrl`, `originAddress`, `destAddress`, `acceptedQuoteId` ni `assignedOperatorProfileId`.

```gherkin
Escenario: por confirmar
  Dado un servicio AWAITING_PAYMENT asignado al operador A con foto y direcciones
  Cuando A pide el detalle
  Entonces recibe las coordenadas redondeadas y los importes
  Y no recibe el nombre, el teléfono, las direcciones, la foto ni la ubicación exacta

Escenario: cancelado sin pago
  Dado un servicio CANCELLED cuyo pago quedó FAILED y que sigue asignado al operador A
  Cuando A pide el detalle
  Entonces recibe lo mismo que por confirmar
```

## REQ-OD-002: el detalle del operador con el pago confirmado

Con el pago `CONFIRMED` el operador asignado recibe lo de hoy: el servicio completo, con `payment`, sin `client` ni `clientProfileId`.

## REQ-OD-003: la lista del operador

`GET /api/operator/services` conserva la forma del ADR-021. Por cada servicio con el pago sin confirmar: `originAddress` y `destAddress` en `null`, coordenadas con 3 decimales y `client` con `name` y `phoneNumber` en `null`. Con el pago `CONFIRMED`, los valores reales.

## REQ-OD-004: el cliente ve al operador

`GET /services/:id` del dueño y del admin trae `operator`: `null` sin operador asignado; con el pago sin confirmar, `{ truckType }`; con el pago `CONFIRMED`, también `name`, `phoneNumber` y `licensePlate`. La lista de cotizaciones del cliente (`GET /services/:id/quotes`) no trae la placa.

## REQ-OD-005: la app

La pestaña Activo del operador muestra el servicio cuando `client.name`, `client.phoneNumber` y las direcciones vienen en `null`, sin fallar.

## REQ-OD-006: corrección del spec de #231

REQ-CR-002, REQ-CR-005 y REQ-CR-006 de `231-confirmar-con-reserva` dicen 409 donde el código responde 403 al operador y al admin: `PATCH /services/:id/status` los rechaza antes de evaluar la transición. El 409 es del cliente dueño.
