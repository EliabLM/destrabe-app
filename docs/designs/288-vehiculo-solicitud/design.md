# Design — 288: tipo de vehículo, marca y línea en la solicitud

**Spec:** `docs/specs/288-vehiculo-solicitud/spec.md`. Design visual: capturas C120–C124, C130, C131 y O70 del spec #284.

## D1 — Shared

`VehicleType` en `shared/src/types/service.ts`; `vehicleTypeSchema`, `VEHICLE_DESCRIPTION_MAX_LENGTH = 60` en `inputBounds.schema.ts`; `createServiceSchema` exige ambos (`vehicleDescription` con `trim().min(1).max(60)`). Los esquemas estrictos de la lista del cliente y del operador agregan los dos campos nulables.

## D2 — Base

`enum VehicleType`, `Service.vehicleType VehicleType?` y `Service.vehicleDescription String?`. Migración `20261230100000_service_vehicle`, solo aditiva. La API exige los datos; la base admite vacío por las solicitudes anteriores.

## D3 — Backend

- `POST /services` los guarda y los devuelve.
- `GET /services` y la lista del operador los eligen en el `select`; `GET /services/nearby` en el SQL.
- `toOperatorPreview` los agrega a su lista de campos permitidos (ADR-021): el detalle abierto, el asignado sin pago y el cancelado salen de ahí.

## D4 — App

`app/src/lib/vehicle.ts` con las etiquetas, las aclaraciones y `vehicleSummary`. `ServiceCard` muestra el resumen. `NewServiceScreen` agrega la selección y el campo, y valida con `createServiceSchema`.

## Pruebas

Contrato HTTP con base real (`db/services.vehicle.test.ts`), esquemas compartidos, rutas sin base y pantallas Jest.
