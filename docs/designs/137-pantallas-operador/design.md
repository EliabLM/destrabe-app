# Design — 137: pantallas del operador

## Neto estimado

`GET /quotes/estimate` en `routes/quotes.routes.ts`, junto a la aceptación. Llama a `calculateCommission(amount, env.PAYMENT_COMMISSION_RATE)`, igual que al crear el Payment, así que la tasa vive solo en el backend. Es una consulta y no un campo de `POST /services/:id/quotes` porque el operador la necesita antes de enviar. Los esquemas de la consulta y la respuesta van en `@destrabe/shared`. No hay migración.

La app consulta el estimado 300 ms después de la última tecla y solo muestra el que corresponde al importe escrito. Si la consulta falla, se avisa y se puede enviar igual.

## Servicio activo

La lista `GET /api/operator/services` solo trae estado e importe del pago, y su esquema es estricto: sumar campos rompería los APK ya instalados. Los importes salen de `GET /services/:id`, que ya entrega `commission` y `operatorAmount` al operador asignado.

## Disponibilidad

Al abrir, lee `GET /api/me` para mostrar el estado real. Si el GPS aún no responde, apagar usa el último punto guardado en el servidor.

## Distancia

Se calcula en la app entre el punto "Buscar desde" y el origen aproximado (3 decimales) que ya entrega `GET /services/nearby`.

## Componentes

Los de #131: `MapPicker`, `ServiceCard`, `Sheet`, `Switch`, `AlertDialog`, `Alert`, `Toast`, `EmptyState` y `SkeletonCard`. Con esto `LocationPicker` y `MapboxPicker` quedan sin uso y se borran.

## Diferencias con el Design

- Activo muestra lo que recibe en vez del total (decisión de Eliab, 7-dic) y suma los datos del cliente (#137).
- Los fallos se muestran en un aviso dentro de la pantalla, no en un aviso breve, para que no desaparezcan.
