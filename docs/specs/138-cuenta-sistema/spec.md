# Spec — 138: Cuenta, borrado, Ser operador y pantallas de sistema

## Requisitos

- **REQ-CTA-001 Cuenta.** Muestra el celular y el rol; el operador ve además tipo de vehículo y placa. Tiene Términos de uso, Aviso de privacidad, "Cerrar sesión" (con diálogo) y "Eliminar mi cuenta". El cliente tiene "Ser operador" dentro de Cuenta y ya no está en el encabezado de Mis servicios.
- **REQ-CTA-002 Borrado.** Un diálogo explica qué se borra, qué se conserva y que no se deshace. Mientras se elimina se ve "Eliminando cuenta…" y no se puede repetir. Con un servicio activo, un diálogo explica por qué no se puede. Si falla, queda un aviso con "Reintentar", que vuelve a pedir confirmación.
- **REQ-CTA-003 Ser operador.** El código se revisa antes de enviarlo: "Canjear invitación" solo se activa con 64 caracteres válidos y un código mal escrito se avisa en el campo. Mientras se canjea se ve "Canjeando…". Un código no válido, vencido o usado se explica y se invita a pedir otro. Los demás fallos explican cómo seguir, incluido "Ya la canjeé: actualizar mi estado". El código se borra tras cada intento y al salir.
- **REQ-SIS-001 Arranque.** Mientras cargan la app y la sesión se ve el logo provisional con un indicador de carga.
- **REQ-SIS-002 Sin conexión.** Conserva la sesión, ofrece "Reintentar" y "Cerrar sesión" y se recupera sola cuando vuelve la red, sin pasar por la pantalla de carga entre intentos. Una respuesta que llega después de cerrar sesión no restaura la sesión.
- **REQ-SIS-003 Administrador.** Explica que use el panel de administración y permite cerrar sesión.
- **REQ-SIS-004 Desarrollo.** "Configuración incompleta" nombra la variable que falta. El mapa sin token ya lo cumple `MapPicker` (#131).
- **REQ-SIS-005 Textos y diálogos.** En usted, sin emojis. No queda ningún `Alert.alert` en la app.

## Escenarios

- Dado un cliente, cuando abre Cuenta y toca "Ser operador", entonces ve el campo "Código de invitación".
- Dado un cliente con un servicio activo, cuando confirma la eliminación, entonces ve "Todavía no puede eliminar su cuenta" y sigue con la sesión abierta.
- Dado un fallo de red al eliminar, cuando toca "Reintentar" y confirma, entonces la cuenta se elimina y vuelve al ingreso.
- Dado un código de 63 caracteres, entonces "Canjear invitación" está deshabilitado y el campo lo avisa.
- Dado un código vencido, cuando lo canjea, entonces ve que no sirve y que pida uno nuevo.
- Dado un teléfono sin red al abrir la app, cuando vuelve la red, entonces la app entra sin que la persona toque nada.
