# Propuesta — 240: subir la cotización mínima a $50.000

**Issue:** #240 (spec #227) · **Rama:** `feature/240-cotizacion-minima` · **Depende de:** nada

## Por qué

La reserva que paga el cliente por la app es la comisión de Destrabe. Con el mínimo actual de $10.000 la reserva puede ser tan pequeña que el costo de la pasarela se la come. El spec #227 fija el mínimo en $50.000.

## Qué cambia

- `QUOTE_AMOUNT_MIN_COP` pasa de 10.000 a 50.000. Crear una cotización y pedir el estimado con menos de eso responde 400.
- La app muestra el nuevo mínimo en la ayuda del campo y en el mensaje de rango.
- Aceptar una cotización guardada por debajo del mínimo sigue funcionando: `expectedAmount` ya no se valida contra el mínimo.
- Las pruebas y los datos de ejemplo usan importes de al menos $50.000.

## Fuera de alcance

El resto del spec #227 (Wompi, reserva, plazo de pago). Sin migración: las cotizaciones guardadas no se tocan.

## Rollback

Revertir el PR. Sin migración.
