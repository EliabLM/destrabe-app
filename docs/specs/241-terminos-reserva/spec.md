# Spec — 241: términos y aviso de privacidad con la reserva

Spec de origen: #227 (decisión "Otros": los textos dejan de decir que Destrabe transfiere el pago). Siguen siendo borradores hasta #223.

## Requisitos

- **REQ-LEG-241 Modelo de pago.** Ningún texto legal dice que Destrabe recibe el pago completo ni que le transfiere al operador. Dicen que el cliente paga la reserva a Destrabe por la app y el resto directo al operador.
- **REQ-LEG-242 Plazo y datos.** Los términos explican el plazo de 10 minutos para pagar la reserva y qué pasa al vencer. Los términos y el aviso dicen que el nombre y el teléfono se comparten entre cliente y operador solo cuando se confirma el pago de la reserva.
- **REQ-LEG-243 Versión.** `TERMS_VERSION` sube a `2026-12-25` y los dos documentos llevan esa versión y su fecha de vigencia.
- **REQ-LEG-244 Cuenta.** Los términos dicen que la cuenta no se puede eliminar con un servicio por confirmar o activo, como hace el backend.

## Escenarios

- Dado alguien que abre `/legal/terminos`, entonces lee que la reserva la recibe Destrabe, que el resto se paga al operador y que tiene 10 minutos.
- Dada una app instalada con la versión anterior, cuando registra un teléfono nuevo, entonces recibe 400 `TERMS_NOT_ACCEPTED` hasta actualizar (ADR-027).
- Dada una persona que ya tiene cuenta, entonces sigue entrando sin aceptar de nuevo (ADR-027).
