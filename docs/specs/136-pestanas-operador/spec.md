# Spec — 136: navegación del operador con 4 pestañas

## Requisitos

- **REQ-PO-001 Pestañas del operador.** Un operador con perfil ve abajo, en este orden, Disponible, Cercanos, Activo y Cuenta, cada una con icono y texto. Abre en Disponible. La pestaña elegida se distingue y se anuncia como seleccionada.
- **REQ-PO-002 Una pantalla por pestaña.** Cada pestaña abre la pantalla actual de su sección, con el encabezado del Design: «Disponibilidad», «Servicios cercanos», «Servicio activo» y «Cuenta».
- **REQ-PO-003 Se conserva el estado.** Al cambiar de pestaña y volver, la pantalla sigue como estaba. Activo vuelve a consultar cada vez que se abre.
- **REQ-PO-004 Sin consultas a escondidas.** Cercanos consulta cada 10 s solo mientras está a la vista; al volver, consulta enseguida.
- **REQ-PO-005 Cliente.** No ve pestañas. En el encabezado de Mis servicios, un icono «Cuenta» abre su cuenta. «Ser operador» sigue en el encabezado hasta #138.

## Escenarios

- Dado un operador con sesión, cuando abre la app, entonces ve las 4 pestañas y Disponible está elegida.
- Dado un operador, cuando toca Cercanos, Activo, Cuenta y Disponible, entonces ve la pantalla de cada una.
- Dado un cliente con sesión, cuando abre la app, entonces no hay pestañas y el icono «Cuenta» abre su cuenta.
- Dado un operador que ya eligió desde dónde buscar, cuando pasa a otra pestaña, entonces no se piden más servicios cercanos; cuando vuelve, se piden de nuevo.
