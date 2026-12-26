# Spec: prueba determinista del índice parcial de servicios abiertos (#278)

## Qué falla

`backend/__tests__/db/services.expiry.test.ts` comprueba con `EXPLAIN` que la búsqueda de cercanos puede usar `Service_open_origin_geog_idx`. Con un solo servicio en la tabla, el plan depende de las estadísticas: si Postgres ya analizó la tabla (el autovacuum lo hace cuando quiere), `Service_status_idx` cuesta menos y la prueba falla. `enable_seqscan = off` no lo evita, porque los dos son índices.

## Comportamiento esperado

- La prueba quita los demás índices de `Service`, salvo la llave primaria, dentro de una transacción que se revierte. Así el plan usa el índice parcial siempre que la consulta lo admita, sin importar el costo de los otros.
- Se comprueba también el predicado del índice: uno más amplio seguiría sirviendo a la consulta y el plan solo no lo detecta.
- El esquema queda igual al terminar.

## Escenarios

- Pasa sin estadísticas y con `ANALYZE`, con la tabla vacía, con un servicio abierto, con muchos cerrados y con muchos abiertos.
- Falla si se borra el índice parcial.
- Falla si su predicado se reduce (solo `PENDING`) o se amplía (también `ACTIVE`).

## Fuera de alcance

Que Postgres elija este índice en producción: depende de los datos reales. La consulta y las migraciones no cambian.
