# Design — 291: vehículos que carga el operador

**Spec:** `docs/specs/291-vehiculos-operador/spec.md`. Design visual: capturas O80–O86 y O94 del spec #284.

## D1 — Shared

`vehicleTypesSchema` (lista de `vehicleTypeSchema`, de 1 a 5, sin repetir) en `service.schema.ts`. `createOperatorProfileSchema` la exige. `updateOperatorProfileSchema` es estricto y solo tiene `vehicleTypes`.

## D2 — Base

`OperatorProfile.vehicleTypes VehicleType[]` con valor por defecto los 5 tipos. Migración `20261231140000_operator_vehicle_types`, solo aditiva: la columna nace con el valor por defecto en las filas existentes.

## D3 — Backend

- `backend/src/services/operatorVehicles.ts`: `receivesVehicle(types, vehicleType)` (sin tipo, siempre) y `findOperatorViewer(userId, service)`, que devuelve el id del perfil y si la solicitud le corresponde: tipo marcado o cotización propia.
- `GET /services/nearby` agrega `(s."vehicleType" IS NULL OR s."vehicleType" = ANY(<tipos>))`. Un operador sin perfil no se filtra por tipo: ve todas, como antes, y no puede cotizar.
- `GET /services/:id` y `GET /services/:id/photos/:photoId` usan `findOperatorViewer`; `canSeePhotos` recibe `receives` en el `PhotoViewer`.
- `POST /services/:id/quotes` lanza `ConflictError('…', 'VEHICLE_TYPE_NOT_CARRIED')` antes de la transacción.
- `PATCH /api/operator/profile` actualiza la lista con `lockActiveAccount` (ADR-026).

## D4 — App

- `VehicleTypesPicker` (casillas con ícono y aclaración) en `components/`.
- `OperatorProfileScreen` la agrega y valida con `createOperatorProfileSchema`.
- `operatorStore` (zustand) guarda la lista y el aviso. Cuenta y Cercanos la llenan con `GET /api/me`; cerrar sesión la vacía.
- `VehicleTypesScreen` en `OperatorAccountStack` la carga siempre del servidor, la guarda con `PATCH`, deja el aviso en el store y vuelve a Cuenta. Cercanos lo abre con `initial: false`, para que Cuenta quede debajo.
- `AccountScreen` agrega la fila; `NearbyServicesScreen` cambia el vacío; `QuoteSheet` muestra el diálogo con el código `VEHICLE_TYPE_NOT_CARRIED`.

## Pruebas

Contrato HTTP con base real (`db/operator.vehicleTypes.test.ts`), esquemas compartidos y pantallas Jest con la red simulada.
