# Spec — 133: Mis servicios y Nuevo servicio según el Design

**Basado en:** `docs/proposals/133-mis-servicios/proposal.md`. Tableros C10 a C14 y C20 a C24 del Design.

## Mis servicios

- **REQ-MS-001 Tarjetas.** Cada servicio muestra tipo (Avería o Traslado), estado en español, fecha y lugar (coordenadas). Tocarla abre el detalle.
- **REQ-MS-002 Cargando.** Mientras llega la primera página se ve el esqueleto de tarjetas.
- **REQ-MS-003 Vacío.** «Aún no tiene servicios» y el botón «Pedir mi primer servicio».
- **REQ-MS-004 Nuevo.** Con servicios hay un botón «Nuevo servicio». No se muestra en los demás estados.
- **REQ-MS-005 Sin conexión.** Si la lista no carga por falta de red: «Sin conexión» con «Reintentar». La app vuelve a intentar sola cada 5 s mientras la pantalla está a la vista.
- **REQ-MS-006 Otro fallo.** «No pudimos cargar sus servicios», el motivo y «Reintentar».
- **REQ-MS-007 Página siguiente.** Si no carga, los servicios ya vistos se conservan y abajo se lee «No pudimos cargar más servicios.» con «Reintentar». Si fue por falta de red, también se recupera sola.

## Nuevo servicio

- **REQ-NS-001 Tipo.** Avería (por defecto) o Traslado.
- **REQ-NS-002 Destino.** En un Traslado, «Solicitar» está deshabilitado hasta marcar el destino y se lee «Marque el destino en el mapa para continuar.».
- **REQ-NS-003 Ubicación.** Se ve «Buscando su ubicación…». Sin GPS hay un aviso y el punto se marca a mano. Sin origen no se puede solicitar.
- **REQ-NS-004 Descripción.** Muestra `escritos/500`, conserva todo lo escrito y, si pasa del máximo, dice cuánto lleva y no deja solicitar. El campo no crece sin límite.
- **REQ-NS-005 Envío.** Mientras envía se lee «Solicitando…» y no se puede repetir. Al terminar vuelve a Mis servicios. Si falla, un aviso en la pantalla dice qué pasó y se puede reintentar.
- **REQ-NS-006 Sin token de Mapbox.** Se ve el marcador de posición; una Avería con GPS se puede pedir.
- **REQ-NS-007 Textos y estilo.** Trato de usted, sin emojis, componentes comunes y sin estilos en línea.

## Mapa

- **REQ-MP-001 Pin.** El punto elegido se marca con un pin cuya punta señala el lugar.

## Escenarios

- Dado un cliente sin servicios, cuando toca «Pedir mi primer servicio», entonces abre Nuevo servicio.
- Dado un teléfono sin red, cuando vuelve la red, entonces la lista aparece sin tocar nada.
- Dado un Traslado sin destino, cuando toca el mapa de destino, entonces «Solicitar» se activa.
- Dada una solicitud en camino, cuando toca «Solicitar» otra vez, entonces no se envía otra.
- Dada una descripción de 512 caracteres, entonces lee «La descripción admite máximo 500 caracteres (lleva 512).».
