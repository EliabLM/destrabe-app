# Decisiones por zona

Antes de cambiar código, busque su zona y lea los ADR que le aplican. El código no los menciona.

| Zona                            | ADR                                                              | Qué decide                                                             |
| ------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Todo el repo                    | [ADR-007](../architecture/spec-tecnica-destrabe-app.md)          | Monorepo con npm workspaces                                            |
| Dependencias: Prisma            | [ADR-043](./ADR-043-effect-forzado-para-prisma.md)               | `effect` se fuerza por encima de la versión que pide Prisma            |
| Dependencias: Prisma            | [ADR-065](./ADR-065-mysql2-forzado-para-prisma.md)               | `mysql2` se fuerza a 3.25.0, por encima de lo que pide Prisma          |
| Dependencias: react-native-svg  | [ADR-066](./ADR-066-css-select-forzado-para-react-native-svg.md) | `css-select` 7 se fuerza para sacar `domutils` y `css-what` con avisos |
| Verificación local              | [ADR-044](./ADR-044-verificacion-local-aislada.md)               | Entorno propio, base local y apagado por PID                           |
| Verificación: evidencia         | [ADR-045](./ADR-045-ayudante-de-evidencia.md)                    | Lo sensible se tapa y la consulta es de solo lectura                   |
| Verificación: evidencia del PR  | [ADR-046](./ADR-046-evidencia-en-el-cuerpo-del-pr.md)            | El check lee el PR por env y no tiene permisos de escritura            |
| Commits del PR: largo de línea  | [ADR-047](./ADR-047-lineas-de-commit.md)                         | El check lee los commits por la API y exime por autor y padres         |
| `app`                           | [ADR-001](../architecture/spec-tecnica-destrabe-app.md)          | React Native con Expo                                                  |
| `app`: mapas                    | [ADR-005](../architecture/spec-tecnica-destrabe-app.md)          | Mapbox como proveedor de mapas                                         |
| `app`: mapas                    | [ADR-037](./ADR-037-ubicacion-gps-o-pin.md)                      | El GPS propone el punto y la persona lo corrige                        |
| `app`: solicitud, un mapa       | [ADR-037](./ADR-037-ubicacion-gps-o-pin.md)                      | Recogida y destino en un mapa; el GPS solo propone la recogida         |
| `backend`: ubicación            | [ADR-037](./ADR-037-ubicacion-gps-o-pin.md)                      | Solo apagar la disponibilidad se acepta sin coordenadas                |
| `app`: actualización            | [ADR-032](./ADR-032-consultas-periodicas.md)                     | Consultas periódicas en vez de tiempo real                             |
| `app`: formularios              | [ADR-033](./ADR-033-un-solo-envio-por-toque.md)                  | Una referencia corta el segundo toque                                  |
| `app`: estilos                  | [ADR-035](./ADR-035-estilos-con-nativewind.md)                   | NativeWind ajustado al Design                                          |
| `backend`: páginas legales      | [ADR-035](./ADR-035-estilos-con-nativewind.md)                   | Repiten a mano los colores de la app                                   |
| `app`: Metro                    | [ADR-035](./ADR-035-estilos-con-nativewind.md)                   | Expo configura solo el monorepo                                        |
| `app`: componentes              | [ADR-036](./ADR-036-componentes-propios.md)                      | Los componentes viven en el repo                                       |
| `app`: formato                  | [ADR-038](./ADR-038-formato-sin-intl.md)                         | Fechas y pesos sin `Intl`                                              |
| `app`: pruebas                  | [ADR-039](./ADR-039-pruebas-de-pantalla.md)                      | Se simula la red, no las funciones de la API                           |
| `backend`                       | [ADR-002](../architecture/spec-tecnica-destrabe-app.md)          | Express y TypeScript en lugar de NestJS                                |
| `backend`: tiempo real          | [ADR-004](../architecture/spec-tecnica-destrabe-app.md)          | Socket.io en el mismo proceso, aún sin construir (ADR-032)             |
| `backend`: logs                 | [ADR-018](./ADR-018-datos-fuera-del-log.md)                      | Los datos sensibles no salen al log                                    |
| `backend`: errores              | [ADR-019](./ADR-019-errores-internos-genericos.md)               | Un 5xx responde un mensaje genérico con el `requestId`                 |
| `backend`: errores              | [ADR-042](./ADR-042-conflictos-con-una-sola-base.md)             | Los conflictos nacen de `ConflictError`                                |
| `backend`: secretos             | [ADR-020](./ADR-020-secretos-en-tiempo-constante.md)             | Los secretos se comparan en tiempo constante                           |
| `backend`: permisos             | [ADR-022](./ADR-022-lo-ajeno-responde-404.md)                    | Lo ajeno responde 404, igual que lo que no existe                      |
| `backend`: avisos               | [ADR-029](./ADR-029-avisos-solo-en-el-log.md)                    | `notifyClient` solo escribe en el log durante la demo                  |
| `backend`: pruebas              | [ADR-040](./ADR-040-bordes-simulados-en-las-pruebas.md)          | Qué se reemplaza; la cobertura suma las de base                        |
| `backend`: pruebas              | [ADR-041](./ADR-041-pruebas-sin-azar.md)                         | El resultado no depende del azar ni del reloj                          |
| Sesión e ingreso                | [ADR-003](./ADR-003-better-auth.md)                              | Better Auth con Postgres propio; `phoneNumber` se lee como `phone`     |
| Sesión e ingreso: app           | [ADR-031](./ADR-031-sesion-en-la-app.md)                         | Solo se borra la sesión si el servidor la rechaza                      |
| Sesión e ingreso: SMS           | [ADR-008](../architecture/spec-tecnica-destrabe-app.md)          | Plivo como proveedor del OTP                                           |
| Sesión e ingreso: SMS           | [ADR-030](./ADR-030-plivo-sin-sdk.md)                            | API REST de Plivo, sin su SDK                                          |
| Sesión e ingreso: SMS           | [ADR-009](./ADR-009-otp-moviles-colombianos.md)                  | OTP solo a móviles colombianos                                         |
| Sesión e ingreso: SMS           | [ADR-014](./ADR-014-limites-de-sms.md)                           | Límites y tope diario de envíos en Postgres                            |
| Sesión e ingreso: SMS           | [ADR-017](./ADR-017-codigos-de-demo-y-pruebas.md)                | Cómo se entra a la demo y a las pruebas sin SMS                        |
| Sesión e ingreso: IP            | [ADR-015](./ADR-015-ip-del-cliente.md)                           | La IP sale solo de proxies de confianza                                |
| Sesión e ingreso: términos      | [ADR-027](./ADR-027-terminos-antes-del-registro.md)              | Sin aceptar los términos no se crea la cuenta                          |
| Sesión e ingreso: borrado       | [ADR-026](./ADR-026-borrar-cuenta-anonimiza.md)                  | Sin cambio de nombre ni teléfono; sin sesiones tras borrar             |
| Cuenta                          | [ADR-026](./ADR-026-borrar-cuenta-anonimiza.md)                  | Borrar la cuenta la anonimiza                                          |
| Solicitudes                     | [ADR-026](./ADR-026-borrar-cuenta-anonimiza.md)                  | Crear una solicitud y eliminar la cuenta no corren a la vez            |
| Perfil de operador y ubicación  | [ADR-026](./ADR-026-borrar-cuenta-anonimiza.md)                  | Escribir el perfil y eliminar la cuenta no corren a la vez             |
| Invitaciones de operador        | [ADR-028](./ADR-028-invitaciones-de-operador.md)                 | Invitación de un solo uso para un teléfono exacto                      |
| Listas de datos propios         | [ADR-013](./ADR-013-identidad-desde-la-sesion.md)                | La identidad sale de la sesión, nunca de la consulta                   |
| Coordenadas y mapas             | [ADR-010](./ADR-010-coordenadas-en-colombia.md)                  | Solo se aceptan puntos dentro de Colombia                              |
| Servicios                       | [ADR-021](./ADR-021-datos-que-ve-el-operador.md)                 | Qué ve un operador antes y después del pago, y al cancelarse           |
| `app`: pestaña Activo           | [ADR-021](./ADR-021-datos-que-ve-el-operador.md)                 | La lista del operador no admite campos nuevos                          |
| `app`: pestaña Activo           | [ADR-032](./ADR-032-consultas-periodicas.md)                     | Por confirmar o activo consulta el detalle; el resto, al abrir         |
| `app`: contacto                 | [ADR-059](./ADR-059-contacto-por-whatsapp.md)                    | "Escribir a Destrabe" abre WhatsApp con un número configurado          |
| Servicios: vista previa         | [ADR-063](./ADR-063-fotos-antes-de-cotizar.md)                   | Fotos, vehículo y kilómetros antes de cotizar (#284)                   |
| Fotos                           | [ADR-064](./ADR-064-fotos-en-bucket-privado.md)                  | Bucket privado, entregadas por la API y borradas a los 90 días         |
| Fotos de la grúa                | [ADR-064](./ADR-064-fotos-en-bucket-privado.md)                  | Carpeta propia, `photoKey` y quién la ve (#296)                        |
| `app`: fotos                    | [ADR-064](./ADR-064-fotos-en-bucket-privado.md)                  | Se reducen en el teléfono y suben después de crear la solicitud        |
| Servicios: cercanos             | [ADR-021](./ADR-021-datos-que-ve-el-operador.md)                 | El filtro por distancia usa la ubicación que se muestra                |
| Servicios: vehículos que carga  | [ADR-021](./ADR-021-datos-que-ve-el-operador.md)                 | Cercanos, vista previa y fotos solo de los tipos marcados (#291)       |
| Servicios: vencimiento          | [ADR-024](./ADR-024-expiracion-por-barrido.md)                   | Los servicios vencen con un barrido en Postgres                        |
| Servicios: por confirmar        | [ADR-050](./ADR-050-liberar-al-operador-sin-pago.md)             | Sin la reserva pagada a tiempo, el operador queda libre                |
| Pagos: hora límite              | [ADR-050](./ADR-050-liberar-al-operador-sin-pago.md)             | No se confirma un pago después de `Payment.dueAt`                      |
| Pagos: intentos                 | [ADR-051](./ADR-051-intentos-de-pago.md)                         | Cada cobro es un intento; el que no confirma queda por devolver        |
| Servicios, cotizaciones y pagos | [ADR-023](./ADR-023-cambios-de-estado-condicionados.md)          | Cada cambio de estado exige el estado de origen                        |
| Cotizaciones y cercanos         | [ADR-025](./ADR-025-una-cotizacion-por-operador.md)              | Varias ofertas por servicio, una por operador                          |
| Cotizaciones                    | [ADR-011](./ADR-011-aceptar-con-importe-visto.md)                | Se acepta con el importe que el cliente vio                            |
| Cotizaciones                    | [ADR-054](./ADR-054-tiempo-de-llegada-obligatorio.md)            | Los minutos de llegada se exigen al cotizar, no al leer                |
| Cotizaciones                    | [ADR-026](./ADR-026-borrar-cuenta-anonimiza.md)                  | Aceptar y eliminar la cuenta no corren a la vez                        |
| Pagos: confirmar                | [ADR-026](./ADR-026-borrar-cuenta-anonimiza.md)                  | Confirmar el pago y eliminar la cuenta no corren a la vez              |
| Cotizaciones y pagos            | [ADR-012](./ADR-012-comision-solo-en-backend.md)                 | La comisión se calcula solo en el backend y se fija al aceptar         |
| Pagos                           | [ADR-048](./ADR-048-solo-la-reserva-por-la-app.md)               | Por la app se paga solo la reserva, con Wompi; reemplaza al ADR-006    |
| Pagos: pasarela                 | [ADR-049](./ADR-049-mercado-pago-retirado.md)                    | Mercado Pago retirado; las columnas `mp*` quedan sin uso               |
| Pagos: avisos de la pasarela    | [ADR-051](./ADR-051-intentos-de-pago.md)                         | El aviso nombra el intento por referencia, no el pago                  |
| Cotizaciones y pagos            | [ADR-048](./ADR-048-solo-la-reserva-por-la-app.md)               | El pago de la reserva confirma el servicio                             |
| Pagos: Wompi                    | [ADR-052](./ADR-052-checkout-de-wompi.md)                        | La reserva se paga en el Web Checkout de Wompi                         |
| Pagos: avisos de Wompi          | [ADR-052](./ADR-052-checkout-de-wompi.md)                        | Firma por propiedades; una transacción, un intento                     |
| Pagos: configuración            | [ADR-052](./ADR-052-checkout-de-wompi.md)                        | `stub` por defecto; con Wompi, cuatro llaves de un ambiente            |
| Pagos: consulta a Wompi         | [ADR-053](./ADR-053-consultar-el-pago-en-wompi.md)               | El backend consulta al volver, antes y poco después del plazo          |
| Pagos: regreso del checkout     | [ADR-053](./ADR-053-consultar-el-pago-en-wompi.md)               | La vuelta del navegador solo dispara la consulta                       |
| Servicios: cancelar pagado      | [ADR-055](./ADR-055-cancelar-un-servicio-pagado.md)              | El backend decide la devolución y la confirma al cancelar              |
| Servicios: no llegó             | [ADR-058](./ADR-058-operador-no-llego.md)                        | Desde qué hora se reporta; cancela con devolución completa             |
| Devoluciones                    | [ADR-055](./ADR-055-cancelar-un-servicio-pagado.md)              | Un caso por intento; el pago sigue confirmado mientras esté abierto    |
| Devoluciones: correo            | [ADR-056](./ADR-056-correo-por-devolucion-nueva.md)              | Un proceso avisa cada caso pendiente, con reintentos y límite          |
| Devoluciones: pagos tardíos     | [ADR-057](./ADR-057-caso-por-cobro-sin-confirmar.md)             | Cada cobro por devolver abre su caso; el barrido, los que falten       |
| Devoluciones: administrador     | [ADR-060](./ADR-060-cierre-de-devoluciones.md)                   | Qué ve el administrador y qué cambia al cerrar un caso                 |
| Devoluciones: fecha máxima      | [ADR-060](./ADR-060-cierre-de-devoluciones.md)                   | 3 días hábiles en Colombia, calculados en `shared`                     |
| `app`: cancelar y reportar      | [ADR-061](./ADR-061-cancelar-y-devolucion-en-la-app.md)          | La cuenta informa; la regla se consulta al tocar y al confirmar        |
| `app`: Mis devoluciones         | [ADR-061](./ADR-061-cancelar-y-devolucion-en-la-app.md)          | Los casos y la fecha máxima salen del backend                          |
| `app`: administrador            | [ADR-062](./ADR-062-administracion-en-la-app.md)                 | Devoluciones e invitaciones en la app; el caso, por 6 caracteres       |
| Cuenta: devolución pendiente    | [ADR-057](./ADR-057-caso-por-cobro-sin-confirmar.md)             | Con una devolución pendiente la cuenta no se elimina                   |
| Pagos: app                      | [ADR-034](./ADR-034-verificar-el-pago-en-la-app.md)              | El estado y la hora límite salen del backend, no del navegador         |

## Agregar uno

- Un ADR por decisión, en `ADR-NNN-<tema>.md`, con la línea "Aplica a" y una fila en la tabla por cada zona.
- Tome el número que sigue. Los ADR-001 a ADR-008, salvo el 003, están en la sección final de la spec técnica. Salte el 016: en este repo ya nombra un ADR de infraestructura.
- Si la decisión cambia, marque el anterior como reemplazado y escriba uno nuevo.
