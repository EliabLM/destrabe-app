# ADR-026: borrar la cuenta la anonimiza

**Fecha:** 6 de diciembre de 2026 (#21); ampliado el 12 de diciembre de 2026 (#185, #190, #202, #204, #206) y el 25 de diciembre de 2026 (#231, #243, #245, #246)
**Estado:** Aceptado
**Aplica a:** `backend/src/services/accountDeletion.ts`, `backend/src/services/photoCleanup.ts`, `backend/src/services/paymentSettlement.ts`, `backend/src/services/refundCases.ts`, `backend/src/lib/auth.ts`, `DELETE /api/me`, `POST /quotes/:id/accept`, `POST /services`, `POST /services/:id/quotes`, `POST /services/:id/cancel`, `POST /services/:id/no-show`, `POST /api/operator/profile` y `PATCH /api/operator/location`

## Contexto

Google Play pide una forma de borrar la cuenta. Los servicios, las cotizaciones y los pagos deben conservarse, y la base de datos impide borrar a quien los tiene (`onDelete: Restrict`, #15).

## Decisión

La fila del usuario se queda sin datos personales, y el perfil de operador sin ubicación, foto, cuenta de cobro ni placa. Los servicios que pidió como cliente, menos uno `ACTIVE`, pierden direcciones, coordenadas de destino, descripción y foto, y su origen queda en `0, 0`. Se borran sus sesiones, sus códigos y sus invitaciones, y se cancelan sus solicitudes abiertas. Todo va en una transacción.

Con un servicio `ACTIVE` o por confirmar (`AWAITING_PAYMENT`, #231), como cliente o como operador, responde 409 `ACTIVE_SERVICE` y no cambia nada.

Con una devolución pendiente de un servicio que pidió como cliente, responde 409 `PENDING_REFUND` y no cambia nada (#246, ADR-057): el teléfono hace falta para acordarla. La app explica cada caso según el código.

El borrado se ordena con las demás escrituras de la cuenta usando la fila de `User`. El borrado la bloquea (`FOR UPDATE`) antes de leer los servicios. La aceptación bloquea la del cliente y la del operador (`FOR SHARE`) antes de tocar el servicio. La creación bloquea la del cliente (`FOR SHARE`) antes de escribir el perfil y la solicitud. Crear el perfil de operador, actualizar la ubicación y cotizar bloquean la del operador (`FOR SHARE`) antes de escribir. Todas responden 409 si la cuenta ya se eliminó.

## Consecuencias

- Un dato personal nuevo en `User` o en un perfil debe limpiarse también aquí.
- Las fotos de las solicitudes del cliente salen de la base en la misma transacción y sus archivos se borran del bucket después (ADR-064, #294). Subir una foto toma el bloqueo de la cuenta antes de guardarla, así que nunca queda una en una cuenta eliminada.
- El mismo teléfono puede registrarse de nuevo, con una cuenta distinta.
- `originLat` y `originLng` son obligatorias, así que en un servicio de una cuenta eliminada `0, 0` significa "sin ubicación", no un punto. Quien lea servicios terminados o cancelados puede encontrarlo.
- Las cuentas eliminadas antes de #185 conservan esos datos en sus servicios: no hubo migración.
- El operador que atendió uno de esos servicios deja de ver dónde fue y qué se pidió.
- Las cotizaciones, con su nota, y los pagos no cambian.
- Las cotizaciones de un operador eliminado siguen en la lista del cliente, pero ya no se pueden aceptar.
- Otra vía que cree un servicio, lo ponga en `AWAITING_PAYMENT` o `ACTIVE` o escriba datos personales de una cuenta debe tomar el mismo bloqueo antes de escribir. Aplicar un aviso de pago bloquea la cuenta del cliente y la del operador asignado (`FOR SHARE`) antes de tocar el pago (#231); si no hay operador, bloquea la del cliente (#246). Cancelar un servicio pagado (#243, ADR-055) y reportar que el operador no llegó (#245, ADR-058) toman el mismo bloqueo antes del pago, aunque no ponen el servicio en esos estados: pueden abrir un caso de devolución, que impide el borrado.
- Otra vía que deje una devolución por hacer debe bloquear la cuenta del cliente antes de escribirla. El barrido de ADR-057 no lo hace, porque solo abre casos de intentos que el borrado ya cuenta.
- Un cobro que llega después del borrado abre su caso en una cuenta sin teléfono.
- Los datos que hayan quedado en cuentas eliminadas antes de #204 se conservan: no hubo migración.
- Las solicitudes que hayan quedado con datos antes de #202 los conservan: no hubo migración.

## Alternativas descartadas

- `deleteUser` de Better Auth: borra la fila y falla si hay servicios o pagos.
- Volver nulas `originLat` y `originLng`: exige una migración y cambiar los tipos que consumen la app y el backend.

## Escrituras de Better Auth (#206)

Se ampliaron el 12 de diciembre de 2026. Aplica a `backend/src/lib/auth.ts`. Cubren lo que #204 dejó para #206. No toman el bloqueo de la fila de `User`, porque la librería no escribe dentro de una transacción nuestra:

- La app no cambia el nombre ni el teléfono por esa vía: `/update-user` está desactivado y `/phone-number/verify` rechaza `updatePhoneNumber`.
- Después de crear una sesión, se borra si la cuenta está eliminada. La inserción espera al borrado por la llave foránea a `User`, así que o el borrado la ve y la elimina, o la comprobación posterior ve la cuenta eliminada.

Activar en Better Auth otra ruta que escriba en `User` exige cubrirla aquí. Un ingreso que se cruce con el borrado puede dejar `phoneNumberVerified` en `true` en la cuenta eliminada, ya sin teléfono.
