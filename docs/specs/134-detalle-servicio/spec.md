# Spec — 134: Detalle del servicio, cotizaciones y cancelar la solicitud

**Basado en:** `docs/proposals/134-detalle-servicio/proposal.md`. Tableros C30 a C39 del Design.

## Carga

- **REQ-DS-001 Cargando.** Mientras llega el servicio se ve el esqueleto.
- **REQ-DS-002 No encontrado.** Ante un 404: «No encontramos este servicio», «Puede que ya no exista o que no sea suyo.» y «Volver a mis servicios».
- **REQ-DS-003 Fallo.** Sin red: «Sin conexión», «Reintentar» y reintento solo cada 5 s. Otro fallo: «No pudimos cargar el servicio», el motivo y «Reintentar».

## Solicitud abierta (Pendiente o Cotizado)

- **REQ-DS-004 Servicio.** Arriba, la tarjeta con tipo, estado en español, descripción completa, lugar y fecha.
- **REQ-DS-005 Esperando.** Sin cotizaciones: «Esperando cotizaciones», que la pantalla se actualiza sola y el aviso de los 15 minutos. La pantalla consulta cada 5 s.
- **REQ-DS-006 Cotizaciones.** «1 cotización» o «N cotizaciones» y una `QuoteCard` por cada una: total, minutos, vehículo, placa, nota y «Aceptar». Solo en Cotizado se puede aceptar.

## Aceptar

- **REQ-DS-007 Procesando.** La tarjeta dice «Aceptando…»; las demás y «Cancelar solicitud» quedan deshabilitadas. Al terminar abre Pago.
- **REQ-DS-008 Precio cambiado.** 409 `QUOTE_CHANGED`: diálogo «El operador cambió el precio» con el importe nuevo y «Ver cotizaciones»; la lista se actualiza.
- **REQ-DS-009 No disponible.** Otro 409 o un 404: diálogo «Ya no disponible» con «Entendido»; la lista se actualiza.
- **REQ-DS-010 Otro fallo.** Un aviso en la pantalla dice qué pasó y se puede reintentar.

## Cancelar

- **REQ-DS-011 Botón.** «Cancelar solicitud» solo en Pendiente y Cotizado.
- **REQ-DS-012 Confirmación.** Pide confirmar en un `AlertDialog`; «Seguir esperando» no envía nada. Al confirmar, `PATCH /services/:id/status` con `CANCELLED`, se ve el servicio cancelado y un aviso breve «Solicitud cancelada.».
- **REQ-DS-013 Fallo.** Si no se puede, un aviso dice por qué y la pantalla se actualiza.

## Después de aceptar

- **REQ-DS-014 Por pagar.** Cotización aceptada (vehículo, placa y total), «Falta el pago.» y «Ir a pagar $X».
- **REQ-DS-015 Pagado.** Cotización aceptada y «Pago confirmado.».
- **REQ-DS-016 Rechazado.** «El pago fue rechazado.» y «Ver el pago».
- **REQ-DS-017 Completado.** Cotización aceptada y «Servicio completado.».
- **REQ-DS-018 Cancelado.** Dice que fue cancelado (y que no recibió cotizaciones, si es el caso), sin botones.

## Importes

- **REQ-DS-019 Sin comisión.** Ni el detalle ni Pago muestran al cliente la comisión ni lo que recibe el operador.

## Escenarios

- Dado un servicio Cotizado, cuando el operador cambia el precio antes de «Aceptar», entonces el cliente lee el importe nuevo y no se crea ningún pago.
- Dado un servicio Pendiente, cuando toca «Cancelar solicitud» y confirma, entonces queda «Cancelado».
- Dado un enlace a un servicio ajeno, entonces lee «No encontramos este servicio».
- Dado un servicio activo con el pago confirmado, cuando abre el detalle, entonces ve vehículo y placa del operador y no ve «Ir a pagar».
