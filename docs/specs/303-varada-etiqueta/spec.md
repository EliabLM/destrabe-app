# Spec 303: «Varada» en vez de «Avería»

## Qué falla

El glosario (`GLOSSARY.md`, #285) fija **Varada** y pide evitar «avería». La app sigue mostrando «Avería» para el tipo de servicio `BREAKDOWN` (`serviceTypeLabel` en `app/src/lib/status.ts`).

## Comportamiento esperado

- `serviceTypeLabel('BREAKDOWN')` devuelve «Varada»; `TOWING` sigue en «Traslado».
- Ninguna pantalla de la app dice «Avería»: tarjetas, detalle, pago, reembolsos, avisos de cancelación y vista previa usan «Varada».
- El valor `BREAKDOWN` en la API y en `@destrabe/shared` no cambia.

## Escenarios

1. Dado un servicio `BREAKDOWN`, cuando se muestra su tarjeta o su detalle, entonces el texto dice «Varada».
2. Dado un aviso de cancelación, entonces dice «El servicio de Varada … quedó cancelado».
3. Dada una solicitud a la API, entonces el tipo sigue siendo `BREAKDOWN`.
