# Propuesta — 252: reglas de cancelación en los términos

**Issue:** #252 · **Spec padre:** #228 · **Rama:** `feature/252-reglas-cancelacion-terminos`

## Por qué

Los términos dicen que, después de pagar la reserva, el servicio se cancela "en los casos y con las consecuencias que muestre la app". El backend ya aplica reglas concretas (#243, #245 y #246), y quien paga debe poder leerlas antes.

## Qué cambia

- Los términos tienen una sección de cancelaciones y devoluciones: quién cancela, cuándo se devuelve la reserva, el reporte de no llegada, los pagos que no confirman el servicio y el plazo de 3 días hábiles.
- La regla de no devolver después de 5 minutos queda marcada como pendiente de revisión de un abogado.
- Los términos y el aviso dicen que la cuenta no se elimina con una devolución pendiente. El aviso nombra los datos de cancelaciones, reportes y devoluciones.
- Sube la versión de los dos textos y de `TERMS_VERSION`.

## Alternativas descartadas

- Explicar las reglas solo en la pantalla de cancelar: el cliente las conocería después de pagar.
- Quitar la marca de borrador: los textos definitivos son de #223.

## Fuera de alcance

Los textos legales definitivos (#223), las pantallas (#249 a #251) y pedir a quien ya tiene cuenta que acepte la versión nueva.

## Rollback

Volver a la versión anterior. No hay migración. La app y el backend deben volver juntos, porque comparten la versión de los términos (ADR-027).
