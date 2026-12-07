# Design — 138: Cuenta, borrado, Ser operador y pantallas de sistema

Sin cambios en el backend ni dependencias nuevas.

## Cuenta

Vehículo y placa del operador salen de `GET /api/me`. Si falla, se muestra solo "Operador". El 409 de `DELETE /api/me` es el servicio activo.

## Ser operador

No hay endpoint para consultar una invitación sin canjearla, así que "validar antes de canjear" es revisar el formato (64 caracteres hexadecimales, el que acepta el backend). Vencimiento, uso y dueño los decide el canje (`INVALID_INVITATION`).

## Sin conexión

Reintenta `hydrate` cada 5 s y al volver la app al primer plano. No se usa NetInfo: sería un módulo nativo nuevo y lo que importa es que responda el servidor, no solo que haya red. `hydrate` conserva `sessionError` hasta tener respuesta, para no parpadear a la pantalla de carga, y descarta la respuesta si el token cambió mientras tanto.

## Arranque

Un componente `BootScreen` para `App` y `RootNavigator`. El color de la pantalla nativa (`app.json`) pasa al asfalto del tema para que no cambie de color al abrir.

## Diferencias con el Design

- Un fallo al eliminar se muestra en un aviso con "Reintentar", no en un aviso breve (igual que en #137).
- La invitación no válida tiene su propio texto ("vencida, usada o de otro celular").
- La nota "Solo la ve el equipo de desarrollo" aparece solo en modo desarrollo.
