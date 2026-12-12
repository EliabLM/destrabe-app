# ADR-026: borrar la cuenta la anonimiza

**Fecha:** 6 de diciembre de 2026 (#21); ampliado el 12 de diciembre de 2026 (#185, #190)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/accountDeletion.ts`, `DELETE /api/me` y `POST /quotes/:id/accept`

## Contexto

Google Play pide una forma de borrar la cuenta. Los servicios, las cotizaciones y los pagos deben conservarse, y la base de datos impide borrar a quien los tiene (`onDelete: Restrict`, #15).

## Decisión

La fila del usuario se queda sin datos personales, y el perfil de operador sin ubicación, foto, cuenta de cobro ni placa. Los servicios que pidió como cliente, menos uno `ACTIVE`, pierden direcciones, coordenadas de destino, descripción y foto, y su origen queda en `0, 0`. Se borran sus sesiones, sus códigos y sus invitaciones, y se cancelan sus solicitudes abiertas. Todo va en una transacción.

Con un servicio `ACTIVE`, como cliente o como operador, responde 409 y no cambia nada.

El borrado y la aceptación de una cotización se ordenan con la fila de `User`. El borrado la bloquea (`FOR UPDATE`) antes de leer los servicios. La aceptación bloquea la del cliente y la del operador (`FOR SHARE`) antes de tocar el servicio, y responde 409 si alguna cuenta ya se eliminó.

## Consecuencias

- Un dato personal nuevo en `User` o en un perfil debe limpiarse también aquí.
- El mismo teléfono puede registrarse de nuevo, con una cuenta distinta.
- `originLat` y `originLng` son obligatorias, así que en un servicio de una cuenta eliminada `0, 0` significa "sin ubicación", no un punto. Quien lea servicios terminados o cancelados puede encontrarlo.
- Las cuentas eliminadas antes de #185 conservan esos datos en sus servicios: no hubo migración.
- El operador que atendió uno de esos servicios deja de ver dónde fue y qué se pidió.
- Las cotizaciones, con su nota, y los pagos no cambian.
- Las cotizaciones de un operador eliminado siguen en la lista del cliente, pero ya no se pueden aceptar.
- Otra vía que ponga un servicio en `ACTIVE` debe tomar el mismo bloqueo antes de escribirlo.
- El bloqueo no cubre crear una solicitud. Una creada mientras corre el borrado puede quedar abierta y con sus datos; sus cotizaciones no se pueden aceptar, y el barrido de vencimiento la cancela sin quitarle los datos.

## Alternativas descartadas

- `deleteUser` de Better Auth: borra la fila y falla si hay servicios o pagos.
- Volver nulas `originLat` y `originLng`: exige una migración y cambiar los tipos que consumen la app y el backend.
