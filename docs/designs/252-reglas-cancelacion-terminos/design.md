# Design — 252: reglas de cancelación en los términos

**Spec:** `docs/specs/252-reglas-cancelacion-terminos/spec.md`. Sin migración, rutas ni pantallas nuevas.

## D1 — Sección propia

"Cancelaciones y devoluciones" va como sección 4, después de "Cómo funciona", y las siguientes corren un número. Es una lista de frases completas, porque `renderLegalHtml` no convierte tablas ni listas numeradas.

## D2 — Los minutos se prueban contra `shared`

Los documentos son Markdown y repiten los números. `legal.docs.test.ts` arma las frases con las constantes que usa el backend: si una cambia y el texto no, la prueba falla.

El plazo de 3 días hábiles se compara con el texto literal: al escribir esto no hay una constante en `main`. La fecha exacta la calcula #247, que cuenta desde el día siguiente a la apertura del caso y salta sábados, domingos y festivos. El texto dice lo mismo.

## D3 — Marca para el abogado

Va entre corchetes, como los demás campos pendientes, en la misma línea de la regla que se debe revisar.

## D4 — Versión

`TERMS_VERSION` pasa a `2026-12-26` porque `2026-12-25` ya se usó en #241 con otro texto.
