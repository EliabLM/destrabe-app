# ADR-026: borrar la cuenta la anonimiza

**Fecha:** 6 de diciembre de 2026 (#21)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/accountDeletion.ts` y `DELETE /api/me`

## Contexto

Google Play pide una forma de borrar la cuenta. Los servicios, las cotizaciones y los pagos deben conservarse, y la base de datos impide borrar a quien los tiene (`onDelete: Restrict`, #15).

## Decisión

La fila del usuario se queda sin datos personales, y el perfil de operador sin ubicación, foto, cuenta de cobro ni placa. Se borran sus sesiones, sus códigos y sus invitaciones, y se cancelan sus solicitudes abiertas. Todo va en una transacción.

Con un servicio `ACTIVE`, como cliente o como operador, responde 409 y no cambia nada.

## Consecuencias

- Un dato personal nuevo en `User` o en un perfil debe limpiarse también aquí.
- El mismo teléfono puede registrarse de nuevo, con una cuenta distinta.
- Los servicios conservan sus coordenadas, direcciones, descripción y foto. El aviso de privacidad dice que se quitan las ubicaciones: la diferencia está en #185.

## Alternativa descartada

`deleteUser` de Better Auth: borra la fila y falla si hay servicios o pagos.
