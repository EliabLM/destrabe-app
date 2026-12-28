# Spec — 289: punto de referencia en la recogida y el destino

**Basado en:** `docs/proposals/289-punto-referencia/proposal.md`

## REQ-PR-001: la API guarda un texto opcional por punto

`POST /services` admite `originReference` y `destReference`: texto de hasta 80 caracteres, opcional. Se recorta y un texto vacío se guarda como ausente. Con más de 80 caracteres: 400.

```gherkin
Escenario: referencias válidas
  Cuando un cliente crea un servicio con originReference «Frente a la bomba Terpel»
  Entonces el servicio guarda el texto y el cliente lo lee en su detalle

Escenario: referencia demasiado larga
  Cuando envía una referencia de 81 caracteres
  Entonces la API responde 400 y no crea el servicio

Escenario: sin referencias
  Cuando no envía ninguna
  Entonces el servicio se crea igual y las dos quedan en null
```

## REQ-PR-002: el operador la ve solo con la reserva pagada (ADR-021)

| Estado del servicio                | Operador                                                               | ¿Ve la referencia?         |
| ---------------------------------- | ---------------------------------------------------------------------- | -------------------------- |
| PENDING o QUOTED                   | cualquiera (vista previa, `GET /services/nearby`, `GET /services/:id`) | No                         |
| AWAITING_PAYMENT                   | el asignado                                                            | No                         |
| ACTIVE o COMPLETED, pago CONFIRMED | el asignado                                                            | Sí, en `GET /services/:id` |
| CANCELLED                          | el asignado                                                            | No                         |

`GET /api/operator/services` no las trae en ningún estado: la pestaña Activo las toma de `GET /services/:id`.

```gherkin
Escenario: antes del pago
  Dado un servicio con referencias en PENDING, QUOTED o AWAITING_PAYMENT
  Cuando un operador lo consulta
  Entonces la respuesta no trae ninguna referencia

Escenario: con la reserva pagada
  Dado un servicio ACTIVE con el pago CONFIRMED
  Cuando el operador asignado lo consulta
  Entonces recibe originReference y destReference

Escenario: cancelado
  Dado un servicio pagado que se cancela
  Cuando el operador asignado lo consulta
  Entonces no recibe las referencias
```

## REQ-PR-003: se borra con la cuenta

Al eliminar la cuenta del cliente, `originReference` y `destReference` de sus servicios quedan en `null`.

## REQ-PR-004: la app pide y muestra el texto

- Debajo del punto seleccionado, el campo «Punto de referencia de la recogida» (o «del destino») es opcional, con contador `n/80`.
- Pasar de 80 caracteres muestra «Máximo 80 caracteres. Quite N.» y deshabilita el botón principal.
- El texto de cada punto se conserva al cambiar de punto y se envía al solicitar.
- El operador lo ve en su servicio activo, bajo cada punto, entre comillas «…».

```gherkin
Escenario: el cliente escribe una referencia
  Cuando escribe «Frente a la bomba Terpel» en la recogida y solicita
  Entonces la app envía originReference con ese texto

Escenario: el operador con la reserva pagada
  Dado un servicio activo con referencias
  Entonces la pantalla Activo muestra «Frente a la bomba Terpel» bajo la recogida
```
