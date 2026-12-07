# Spec — 58: mostrar el número de ofertas en los servicios cercanos

**Basado en:** `docs/proposals/58-ofertas-servicio-cercano/proposal.md` · **Capability:** `nearby-services` (app)

## REQ-OF-001: texto del contador

- `quoteCount` 0 → "Sin ofertas"; 1 → "1 oferta"; N > 1 → "N ofertas".

## REQ-OF-002: respuesta sin `quoteCount`

- Si `quoteCount` no es un entero ≥ 0 (ausente, `null`, otro tipo), no hay texto y la tarjeta no muestra contador ni falla.

```gherkin
Escenario: contador
  Dado un servicio cercano con quoteCount 0, 1 o 3
  Entonces la tarjeta muestra "Sin ofertas", "1 oferta" o "3 ofertas"

Escenario: backend anterior
  Dado un servicio cercano sin quoteCount
  Entonces la tarjeta no muestra contador
```
