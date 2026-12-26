# Propuesta — 250: pantallas del operador para cancelar y ver cancelaciones

**Issue:** #250 · **Spec padre:** #228 · **Rama:** `feature/250-pantallas-operador-cancelar`

## Por qué

La API ya deja cancelar un servicio pagado (#243) y reportar que el operador no llegó (#245), pero la app del operador no usa nada de eso. Si no puede ir, no tiene cómo cancelar. Si el cliente cancela, Activo sigue mostrando el servicio y el operador puede hacer el viaje en vano. Además, la API le sigue entregando los datos del cliente después de la cancelación.

## Qué cambia

- El operador cancela un servicio pagado desde Activo, con confirmación.
- Activo se actualiza sola también con el servicio activo.
- Si el cliente cancela o lo reporta, el operador lo ve, con el motivo y cómo escribirle a Destrabe.
- La API deja de entregar al operador los datos del cliente cuando el servicio está cancelado.
- La hoja de cotizar dice que los minutos de llegada faltan.

## Alternativas descartadas

- Ocultar los datos solo en la app: la API los seguiría entregando.
- Un teléfono o correo fijo en el código: el número de contacto lo pone el dueño del producto en la configuración.

## Fuera de alcance

Las pantallas del cliente (#249) y del administrador (#247, #251), y las notificaciones al celular.

## Rollback

Sin migraciones. Volver a la imagen y a la app anteriores no toca datos.
