# Spec — 137: pantallas del operador según el Design

## Requisitos

- **REQ-OPV-001 Neto estimado.** `GET /quotes/estimate?amount=N` responde al operador `{ amount, commission, operatorAmount }` con el mismo cálculo y la misma tasa que crean el Payment. `amount` es un entero entre $10.000 y $2.000.000. Sin sesión 401, otro rol 403, importe inválido 400.
- **REQ-OPV-002 Perfil y placa.** El botón "Crear perfil" está deshabilitado hasta tener tipo de vehículo y placa. Una placa o un enlace mal escritos se avisan junto al campo y no se envía. Al guardar se ve "Creando perfil…" y no se puede repetir. Si falla, el aviso queda en la pantalla con los datos escritos.
- **REQ-OPV-003 Disponibilidad.** La pantalla muestra la disponibilidad que tiene el servidor, con la explicación de cada estado. Mientras se guarda, el interruptor está ocupado. Sin punto en el mapa no se puede activar y un diálogo lo explica. Si falla, se avisa y el interruptor no cambia.
- **REQ-OPV-004 Cercanos.** Sin GPS o sin permiso se avisa y se puede marcar el punto. Estados: sin punto, cargando, vacío, error con "Reintentar" y lista. Cada tarjeta muestra tipo, distancia, número de cotizaciones y el botón "Cotizar". Si falla una actualización, la lista se conserva con un aviso.
- **REQ-OPV-005 Hoja de cotizar.** Se abre sobre la lista. Con un importe válido muestra "Usted recibe" como cifra principal y, en pequeño, el total para el cliente y la comisión, según el backend. Fuera de rango se avisa y no se puede enviar. Enviando: no se puede cerrar ni repetir. Si falla, el aviso queda en la hoja. Sin estar disponible, un diálogo lleva a Disponibilidad. Al enviar, aviso breve y la lista se actualiza.
- **REQ-OPV-006 Activo.** Muestra los datos del cliente, el lugar, el estado del pago, lo que recibe y, en pequeño, el total y la comisión (los del Payment). "Marcar completado" solo con el pago confirmado. Estados: cargando, vacío con enlace a Cercanos, error con "Reintentar" y servicio completado en un diálogo.
- **REQ-OPV-007 Encabezado.** Ninguna pantalla de las pestañas ni el perfil repite el título del encabezado.
- **REQ-OPV-008 Textos.** En usted, sin emojis, con Traslado, Placa, Cotización y Avería.

## Escenarios

- Dado un importe de $95.001 y tasa del 10 %, cuando el operador consulta el estimado y el cliente acepta esa cotización, entonces `operatorAmount` del Payment es igual al estimado.
- Dado un operador disponible en el servidor, cuando abre la app, entonces el interruptor está encendido.
- Dado un operador sin permiso de ubicación, cuando abre Cercanos, entonces ve el aviso y "Elija un punto en el mapa".
- Dado un operador que escribe $95.000 en la hoja, entonces ve "Usted recibe $85.500", el total $95.000 y la comisión $9.500.
- Dado un operador no disponible que envía una cotización, entonces ve "Póngase disponible para cotizar" y puede ir a Disponibilidad.
- Dado un servicio activo con el pago pendiente, entonces "Marcar completado" está deshabilitado.
