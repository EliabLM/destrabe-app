# Spec — 252: reglas de cancelación en los términos

**Basado en:** `docs/proposals/252-reglas-cancelacion-terminos/proposal.md` · **Capability:** `legal-texts` (modificada)

## REQ-LEG-252: cancelar un servicio pagado

Los términos dicen que la reserva se devuelve completa si cancela el operador, o si cancela el cliente hasta 5 minutos después de confirmarse el pago (`CLIENT_REFUND_WINDOW_MINUTES`). Si el cliente cancela después, no hay devolución. Esta última regla lleva la marca de pendiente de revisión de un abogado.

## REQ-LEG-253: el operador no llegó

Los términos dicen desde cuándo se reporta: los minutos que indicó el operador más 15 (`NO_SHOW_MARGIN_MINUTES`), desde que se confirma el pago. Sin ese dato se usan 30 (`NO_SHOW_DEFAULT_ARRIVAL_MINUTES`) y se cuentan como máximo 120 (`QUOTE_ARRIVAL_MAX_MINUTES`). El reporte cancela el servicio y la devolución es completa.

## REQ-LEG-254: pagos que no confirman el servicio

Los términos dicen que se devuelve completo un pago que llega tarde, está repetido, es de otro valor o llega cuando el servicio ya no lo espera.

## REQ-LEG-255: plazo

La devolución tarda máximo 3 días hábiles desde que queda registrada. Ese día no cuenta, ni los sábados, domingos y festivos.

## REQ-LEG-256: cuenta con una devolución pendiente

Los términos y el aviso dicen que la cuenta no se elimina mientras el cliente tenga una devolución pendiente (ADR-057).

## REQ-LEG-257: versión

`TERMS_VERSION` y los dos documentos llevan `2026-12-26`. Los dos siguen marcados como borrador.

## Escenarios

```gherkin
Escenario: leer las reglas antes de pagar
  Cuando alguien abre /legal/terminos sin sesión
  Entonces lee cuándo se devuelve la reserva y que tarda máximo 3 días hábiles

Escenario: app instalada con la versión anterior
  Cuando registra un teléfono nuevo
  Entonces recibe 400 TERMS_NOT_ACCEPTED hasta actualizar la app (ADR-027)

Escenario: persona con cuenta
  Entonces sigue entrando sin aceptar de nuevo (ADR-027)
```
