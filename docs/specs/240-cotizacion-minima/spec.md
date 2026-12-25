# Spec — 240: cotización mínima de $50.000

**Basado en:** `docs/proposals/240-cotizacion-minima/proposal.md` · **Capability:** `quote-creation` (modificada)

## REQ-CM-001: la API rechaza menos de $50.000

- `POST /services/:id/quotes` y `GET /quotes/estimate` exigen un entero COP entre `QUOTE_AMOUNT_MIN_COP` (50.000) y `QUOTE_AMOUNT_MAX_COP` (2.000.000). Fuera de rango: 400 `VALIDATION_ERROR`.
- El máximo no cambia.

```gherkin
Escenario: cotizar con 49.999
  Cuando el operador envía amount 49999
  Entonces responde 400 y no se guarda la cotización

Escenario: cotizar con 50.000
  Cuando el operador envía amount 50000
  Entonces responde 201
```

## REQ-CM-002: la app dice el mínimo

- La ayuda del campo de importe y el mensaje de rango dicen «$50.000» y «$2.000.000», tomados de las constantes de `@destrabe/shared`.

## REQ-CM-003: las cotizaciones menores que ya existen se pueden ver y aceptar

- `POST /quotes/:id/accept` acepta un `expectedAmount` entero positivo hasta `QUOTE_AMOUNT_MAX_COP`, sin el mínimo.
- Ver la cotización no valida el importe guardado.

```gherkin
Escenario: aceptar una cotización vieja de 30.000
  Dado una cotización guardada de 30000 antes del cambio
  Cuando el cliente acepta con expectedAmount 30000
  Entonces el servicio queda ACTIVE y el pago es de 30000
```

## REQ-CM-004: datos de prueba y demo

- Ninguna prueba ni dato de ejemplo crea una cotización por la API con menos de $50.000. La semilla (`seedDev.ts`) no crea cotizaciones.
