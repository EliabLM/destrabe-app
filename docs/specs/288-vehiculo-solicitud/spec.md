# Spec — 288: tipo de vehículo, marca y línea en la solicitud

**Basado en:** `docs/proposals/288-vehiculo-solicitud/proposal.md` · **Capabilities:** `service-request` (modificada)

## REQ-VS-001: datos obligatorios al crear

- `vehicleType` es uno de `MOTORCYCLE`, `CAR`, `PICKUP_SUV`, `VAN`, `TRUCK_BUS`.
- `vehicleDescription` se recorta, no puede quedar vacía y tiene 60 caracteres como máximo.
- Sin alguno, o con un valor inválido, `POST /services` responde 400 `VALIDATION_ERROR` y no crea nada.

```gherkin
Escenario: solicitud sin vehículo
  Cuando el cliente envía la solicitud sin vehicleType
  Entonces la API responde 400 y no se crea el servicio

Escenario: solo espacios
  Cuando vehicleDescription es "   "
  Entonces la API responde 400

Escenario: solicitud completa
  Cuando el cliente envía MOTORCYCLE y " Yamaha NMAX "
  Entonces el servicio guarda MOTORCYCLE y "Yamaha NMAX"
```

## REQ-VS-002: quién lo ve

- Cliente dueño: lista (`GET /services`) y detalle.
- Operador sin asignar: cercanos y detalle abierto (vista previa, ADR-021), también antes del pago.
- Operador asignado: su lista de servicios y el detalle, con o sin la reserva pagada, y con el servicio cancelado.
- Las solicitudes anteriores traen `null` en los dos campos.

## REQ-VS-003: la app

- «Nuevo servicio» pide el tipo (5 opciones; moto aclara «Incluye motocarro y cuatrimoto» y camioneta o SUV, «Incluye campero y picó») y «Marca y línea» («Ej.: Chevrolet Spark»; «Sin año ni placa.»).
- Al solicitar sin esos datos, no se envía y la app dice qué falta: «Faltan 2 datos: el tipo de vehículo y la marca y línea.», «Elija el tipo de vehículo.» y «Escriba la marca y la línea, por ejemplo «Renault Logan».».
- La lista, el detalle y los cercanos muestran «Tipo · Marca y línea», o «Vehículo sin especificar».
