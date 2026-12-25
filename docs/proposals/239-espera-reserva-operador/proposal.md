# Propuesta — 239: pantallas del operador mientras espera la reserva

**Issue:** #239 · **Spec padre:** #227 · **Rama:** `feature/239-espera-reserva-operador`

## Por qué

Cuando el cliente acepta, el servicio queda por confirmar, pero la pestaña Activo solo pide los servicios activos. El operador no se entera de que lo eligieron, ni de cuánto falta para que venza el plazo, y no puede retirarse. Si el pago se confirma, tiene que salir de la pestaña y volver para verlo.

## Qué cambia

- Activo muestra el servicio por confirmar: que todavía no salga, la cuenta regresiva, la vista aproximada y los importes.
- Mientras espera, consulta cada 5 segundos y muestra solo el desenlace: pago confirmado, plazo vencido o solicitud cancelada.
- El operador puede retirarse, con confirmación.
- Al cotizar y en Activo lee "Comisión" y "Recibe del cliente".
- Con el pago confirmado puede llamar al cliente y abrir la ruta.

## Alternativas descartadas

- Agregar el filtro `AWAITING_PAYMENT` a la lista del operador: harían falta dos consultas, y un servicio que se confirma entre las dos no saldría en ninguna.
- Repetir la lista cada 5 segundos: no dice por qué desapareció el servicio. El detalle sí.

## Fuera de alcance

Las pantallas del cliente (#238), las notificaciones al celular y lo que pasa después del pago (#228).

## Rollback

Solo cambia la app. Volver a la versión anterior no toca datos ni la API.
