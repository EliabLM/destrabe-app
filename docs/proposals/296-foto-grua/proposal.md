# Propuesta — 296: foto de la grúa en cada cotización

**Issue:** #296 · **Spec padre:** #284 · **Rama:** `feature/296-foto-grua`

## Por qué

El cliente compara cotizaciones sin ver la grúa y, cuando llega, no sabe reconocerla. El perfil del operador guarda hoy un enlace a una foto que la app no muestra a nadie y que Destrabe no controla (ADR-064).

## Qué cambia

- El operador sube una foto de su grúa, opcional, con la cámara o la galería: al crear el perfil o en Cuenta. La puede cambiar o quitar. La app aclara que es de la grúa, no de la persona, y pide que no se vea la placa.
- La foto va al bucket privado, con el mismo reencodado que las de la solicitud, y la entrega la API con sesión y permiso: su operador, el administrador y los clientes con una cotización o un servicio de ese operador. Los demás reciben 404 (ADR-022).
- El cliente la ve en cada cotización y en el servicio activo. Sin foto, la tarjeta se ve completa.
- La placa y el nombre siguen ocultos hasta el pago (ADR-021).
- Al cambiarla, quitarla o eliminar la cuenta, la anterior se borra del bucket.
- La API deja de recibir y de devolver `OperatorProfile.photoUrl`. Vaciar los enlaces guardados y quitar la columna son de #297.

## Alternativas descartadas

- Reusar `photoUrl` para guardar la clave del archivo: mezclaría enlaces ajenos con archivos propios y no se puede deshacer con un rollback.
- Mostrar la foto también a quien ve la vista previa: el issue la reserva a quien ya trata con el operador.

## Fuera de alcance

Vehículos que carga el operador (#291) y vaciar `photoUrl` (#297).

## Nota de entrega

Usa los módulos nativos de #295; no suma ninguno nuevo.

## Rollback

La migración solo agrega `OperatorProfile.photoKey` (nula). La imagen anterior sigue funcionando sin ella.
