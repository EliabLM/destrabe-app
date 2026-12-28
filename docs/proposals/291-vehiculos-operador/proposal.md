# Propuesta — 291: vehículos que carga el operador

**Issue:** #291 · **Spec padre:** #284 · **Rama:** `feature/291-vehiculos-operador`

## Por qué

El operador recibe solicitudes de vehículos que su grúa no puede cargar. Desde #288 cada solicitud trae su tipo de vehículo, así que se puede filtrar.

## Qué cambia

- El perfil del operador guarda la lista de tipos de vehículo que carga (los 5 de #288). Al crear el perfil es obligatoria y debe traer al menos uno.
- `PATCH /api/operator/profile` cambia la lista. `GET /api/me` la devuelve.
- `GET /services/nearby` solo trae las solicitudes de los tipos marcados. Una solicitud anterior, sin tipo, la ven todos.
- La vista previa (`GET /services/:id`) y las fotos de una solicitud abierta siguen la misma regla (ADR-063). El operador que ya cotizó la sigue viendo.
- `POST /services/:id/quotes` responde 409 `VEHICLE_TYPE_NOT_CARRIED` si el tipo no está marcado.
- La app pide los tipos al crear el perfil, los muestra y los cambia en Cuenta, recuerda los tipos en Cercanos vacío y explica el rechazo al cotizar.
- Migración aditiva: una columna con valor por defecto, todos los tipos. Los operadores actuales quedan con todos marcados.

## Alternativas descartadas

- Columna nula que signifique «todos»: obliga a tratar dos formas del mismo dato.
- Filtrar solo Cercanos y dejar la vista previa y las fotos abiertas: el ADR-063 pide la misma regla para las fotos.

## Fuera de alcance

La foto de la grúa en Cuenta y en el perfil (#296), el mapa y los kilómetros de la vista previa (#292).

## Rollback

La imagen anterior ignora la columna y no exige la lista. Quitarla es un SQL revisado aparte.
