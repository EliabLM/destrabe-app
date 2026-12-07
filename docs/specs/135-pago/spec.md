# Spec — 135: Pago según el Design, con reintentar o cancelar

**Basado en:** `docs/proposals/135-pago/proposal.md`. Tableros C40 a C46 del Design.

## Carga y resumen

- **REQ-PG-001 Carga.** Mientras llega el servicio se ve el esqueleto. Si falla: "Sin conexión" o "No pudimos cargar el pago", con "Reintentar".
- **REQ-PG-002 Resumen.** "Total a pagar", el importe del backend y "Servicio" con el tipo y el vehículo de la cotización aceptada. Nunca la comisión ni lo que recibe el operador.

## Pagar

- **REQ-PG-003 Demostración.** Con `pagoSimulado`: "Pago de demostración. No se cobra dinero.", "Simular pago aprobado" y "Simular rechazo". Mientras se envía: "Procesando el pago…".
- **REQ-PG-004 MercadoPago.** Sin el flag: explica que se abre el navegador y ofrece "Pagar $X". Mientras abre, el botón queda cargando.
- **REQ-PG-005 Verificando.** Al volver: "Verificando el pago…", consulta de inmediato y cada 3 s, y muestra el resultado.
- **REQ-PG-006 Sigue pendiente.** A los 5 minutos sin respuesta: "El pago sigue pendiente", "Consultar de nuevo" (no inicia otro cobro) y "Volver al servicio".
- **REQ-PG-007 No se pudo iniciar.** Un aviso dice qué pasó y el botón de pagar sirve para reintentar.

## Resultado

- **REQ-PG-008 Confirmado.** "Pago confirmado", "Pagó $X. El operador ya puede completar el servicio." y "Volver al servicio".
- **REQ-PG-009 Rechazado.** "El pago fue rechazado", "Reintentar el pago" y "Cancelar servicio".
- **REQ-PG-010 Reintentar.** `POST /payments/:id/retry` y vuelve a la pantalla de pagar. Si no se puede, lo dice y actualiza.
- **REQ-PG-011 Cancelar.** Pide confirmar en un `AlertDialog`; "Volver" no envía nada. Al confirmar, `PATCH /services/:id/status` con `CANCELLED` y se abre el detalle del servicio. Si no se puede, lo dice y actualiza.
- **REQ-PG-012 Servicio cancelado.** No ofrece pagar, reintentar ni cancelar.

## Escenarios

- Dado un pago rechazado, cuando toca "Reintentar el pago" y aprueba, entonces ve "Pago confirmado" con el total.
- Dado un pago rechazado, cuando toca "Cancelar servicio" y confirma, entonces ve el servicio "Cancelado".
- Dado un pago que MercadoPago no confirma en 5 minutos, cuando toca "Consultar de nuevo", entonces la app consulta el estado y no inicia otro cobro.
