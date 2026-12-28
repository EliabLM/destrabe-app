# Spec — 291: vehículos que carga el operador

**Basado en:** `docs/proposals/291-vehiculos-operador/proposal.md` · **Capabilities:** `operator-profile` y `service-request` (modificadas)

## REQ-VO-001: la lista es obligatoria

- `POST /api/operator/profile` exige `vehicleTypes`, una lista de 1 a 5 valores de `VehicleType` sin repetir. Sin ella, vacía o con un valor inválido responde 400 `VALIDATION_ERROR` y no crea el perfil.
- `PATCH /api/operator/profile` recibe `{ vehicleTypes }` con la misma regla y devuelve el perfil. Sin perfil responde 404.
- `GET /api/me` trae `operatorProfile.vehicleTypes`.
- Los perfiles creados antes de #291 quedan con los 5 tipos.

```gherkin
Escenario: perfil sin vehículos
  Cuando el operador crea su perfil con vehicleTypes vacío
  Entonces la API responde 400 y no se crea el perfil

Escenario: cambiar la lista
  Dado un operador con CAR y PICKUP_SUV
  Cuando envía PATCH con [VAN]
  Entonces GET /api/me trae [VAN]
```

## REQ-VO-002: solo recibe los tipos marcados

- `GET /services/nearby` trae las solicitudes cuyo tipo está en la lista y las que no tienen tipo.
- El filtro por distancia no cambia: usa el origen que se muestra (ADR-021). El tipo no depende de la ubicación.
- Un operador sin perfil no se filtra por tipo: ve todas, como antes, y no puede cotizar.
- La vista previa de `GET /services/:id` y las fotos de una solicitud abierta siguen la misma regla para el operador no asignado. Si no le corresponde y no ha cotizado, responde 404 (ADR-022).

```gherkin
Escenario: tipo no marcado
  Dado un operador con [CAR] y dos solicitudes cercanas, CAR y TRUCK_BUS
  Cuando pide los cercanos
  Entonces solo ve la de CAR

Escenario: solicitud anterior
  Dada una solicitud sin tipo
  Entonces la ven todos los operadores
```

## REQ-VO-003: cotizar un tipo no marcado

- `POST /services/:id/quotes` responde 409 `VEHICLE_TYPE_NOT_CARRIED` si la solicitud tiene un tipo que el operador no marcó. No crea ni cambia la cotización.
- Una solicitud sin tipo se cotiza como antes.

## REQ-VO-004: cambiar la lista no afecta lo enviado ni lo asignado

- Las cotizaciones ya enviadas siguen en la lista del cliente y se pueden aceptar.
- El operador que ya cotizó sigue viendo la vista previa y las fotos.
- El operador asignado ve el servicio como antes.

## REQ-VO-005: la app

- «Perfil de operador» pide «Vehículos que carga *» con las 5 opciones. Al crear sin ninguno dice «Marque al menos un tipo de vehículo.». El campo del tipo de grúa se llama «Tipo de grúa *».
- Cuenta muestra «Vehículos que carga» con los tipos marcados y abre la pantalla para cambiarlos. Sin ninguno marcado, «Guardar» se desactiva y avisa. Al guardar vuelve a Cuenta con «Listo. Recibirá solicitudes de N tipos de vehículo.».
- Cercanos vacío dice «Le llegan las de: A y B, a 5 km o menos.» y ofrece «Cambiar vehículos que carga».
- Si la API rechaza la cotización por el tipo, la app muestra «No carga este tipo de vehículo», con «Ir a vehículos que carga» y «Volver».
