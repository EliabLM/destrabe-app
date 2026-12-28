# Spec 297: Vaciar los enlaces de fotos anteriores

Padre: #284. ADR-063 y ADR-064.

## Qué cambia

Antes se pegaba un enlace de foto en la solicitud (`Service.photoUrl`) y en el perfil de la grúa (`OperatorProfile.photoUrl`). La app nunca los mostró y apuntan a sitios externos. Desde #295 y #296 la API ya no los recibe ni los devuelve. Eliab aprobó borrarlos en el grill del 27-dic-2026.

## Comportamiento esperado

- Una migración aditiva deja en `NULL` `Service.photoUrl` y `OperatorProfile.photoUrl`. No toca ninguna otra columna ni fila.
- Las columnas se conservan. Quitarlas es de un despliegue posterior, con su propio issue (#299).
- El código ya no lee ni escribe esas columnas: el borrado de cuenta deja de ponerlas en `null`.
- La migración no usa `DROP`, así que la imagen anterior sigue funcionando (AGENTS.md, «Migraciones y rollback»). Los enlaces borrados no se recuperan.

## Escenarios

1. Dada una solicitud y un perfil con enlace, cuando se aplica la migración, entonces ambos enlaces quedan en `NULL`.
2. Dados los demás campos de esas filas (descripción, `photoKey`, ubicación, estado) y las filas sin enlace, cuando se aplica la migración, entonces no cambian.
3. Dada la migración aplicada, entonces las dos columnas siguen existiendo.
4. Dado el borrado de cuenta, entonces no escribe `photoUrl`.
