# Spec — 169: solo aceptar una cotización activa un servicio

**Issue:** #169 · **Tipo:** fix

## Qué falla

El dueño de un servicio `QUOTED` podía ponerlo en `ACTIVE` con `PATCH /services/:id/status`. El servicio quedaba sin cotización aceptada, sin operador y sin pago, y no se revisaba `expiresAt`. Ya no recibía cotizaciones ni se podía completar.

## Comportamiento esperado

- Un servicio pasa a `ACTIVE` solo con `POST /quotes/:id/accept`.
- `PATCH /services/:id/status` con `ACTIVE` sobre un servicio `QUOTED` propio responde 409 `INVALID_TRANSITION`.
- Cancelar y completar por `PATCH` no cambian.

## Escenarios

```gherkin
Escenario: activar por PATCH
  Dado un servicio QUOTED del cliente
  Cuando el cliente envía PATCH /services/:id/status con ACTIVE
  Entonces recibe 409 INVALID_TRANSITION
  Y el servicio sigue QUOTED, sin operador y sin pago

Escenario: aceptar una cotización
  Dado un servicio QUOTED del cliente
  Cuando el cliente envía POST /quotes/:id/accept con el importe que vio
  Entonces el servicio queda ACTIVE con su operador y un pago PENDING
```

## Fuera de alcance

Corregir datos: un servicio que ya haya quedado `ACTIVE` sin cotización se puede cancelar como cualquier `ACTIVE` sin pago confirmado (`reintentoPago`).
