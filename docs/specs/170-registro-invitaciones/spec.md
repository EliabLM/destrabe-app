# Spec — 170: registrar los fallos de las invitaciones y ocultar las cabeceras sensibles

**Issue:** #170 · **Capability:** `backend-logging`

## Qué falla

- Si falla emitir o canjear una invitación, la ruta responde 500 sin `requestId` y descarta el error: no queda nada en el log.
- `set-cookie` y `x-webhook-token` no se ocultan cuando van en el primer nivel del evento.
- El serializador de errores solo enmascara `message` y `stack`. Las demás propiedades de un error (como `meta` en los de Prisma) pueden llevar un teléfono o un token.

## Comportamiento esperado

- Las dos rutas de invitaciones pasan el fallo inesperado a `errorHandler`: responden 500 genérico con `requestId` y el error queda en el log.
- En un error registrado como `err` o `error`, los textos de cualquier profundidad salen con los teléfonos enmascarados y las cadenas de 64 caracteres hexadecimales (token de invitación o su resumen) como `[REDACTED]`.
- `set-cookie` y `x-webhook-token` salen como `[REDACTED]` también en el primer nivel.

## Escenarios

```gherkin
Escenario: falla emitir o canjear
  Dado un servicio de invitaciones que lanza un error
  Cuando se llama a la ruta de emisión o a la de canje
  Entonces responde 500 con INTERNAL_ERROR y requestId, sin caché
  Y el log tiene una línea de error con ese requestId

Escenario: el error trae el token o el teléfono
  Dado un error con ellos en el mensaje, la causa, una propiedad anidada o el valor lanzado
  Entonces el log no lleva el token ni el teléfono completo

Escenario: cabeceras en el primer nivel
  Cuando se registra un evento con set-cookie o x-webhook-token
  Entonces salen como [REDACTED]
```
