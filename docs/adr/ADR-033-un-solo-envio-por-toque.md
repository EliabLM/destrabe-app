# ADR-033: una referencia corta el segundo toque

**Fecha:** 7 de diciembre de 2026 (#133; #137, #138, #239, #249, #250 y #251 la repiten)
**Estado:** Aceptado
**Aplica a:** `NewServiceScreen`, `OperatorProfileScreen`, `OperatorInvitationScreen`, `QuoteSheet`, `CloseRefundSheet`, `InviteOperator`, el retiro y la cancelación en `ActiveServiceScreen`, y cancelar o reportar en `ActiveServiceView`, en `app/src`

## Contexto

Al enviar, el botón queda deshabilitado. Pero eso solo se ve cuando React vuelve a dibujar, y un segundo toque puede llegar antes y enviar dos veces.

## Decisión

Estos formularios guardan `sending` en un `useRef`, que cambia de inmediato, y salen si ya hay un envío en camino. El estado que deshabilita el botón sigue aparte, porque es lo que ve la persona.

## Consecuencias

- `sending` no se puede reemplazar por el estado del botón, aunque parezcan repetidos.
- Si el envío falla, hay que soltar los dos para dejar reintentar.
- Las demás acciones, como pedir o verificar el código, aceptar una cotización o pagar, dependen del estado que deshabilita el botón.
