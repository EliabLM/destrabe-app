# Spec — 251: pantalla de administrador para las devoluciones

**Basado en:** `docs/proposals/251-pantalla-admin-devoluciones/proposal.md` · **Capability:** `admin-app` (nueva; reemplaza REQ-SIS-003 de #138)

## REQ-AD-001: sección de administrador

- Con rol administrador la app abre "Administración", en la pestaña Devoluciones. La otra es Invitaciones.
- El encabezado tiene "Cerrar sesión", que pide confirmación.

## REQ-AD-002: listas

- Pendientes (al abrir) y Hechas, en el orden que entrega la API.
- "Pendientes" lleva la cantidad. Si hay más de una página, la cantidad cargada seguida de "+".
- Cada caso muestra los últimos 6 caracteres de su número, valor, estado, motivo, fecha en que se pidió y fecha máxima. Las hechas, cuándo se hicieron y la nota.
- Un caso pendiente dice "Pasó el plazo" desde el día siguiente a su fecha máxima, en hora de Colombia y con el reloj del servidor.
- Sin casos, lo dice. Si la carga falla, lo dice y ofrece "Reintentar". Al volver a la pantalla o deslizar hacia abajo, se piden de nuevo.

## REQ-AD-003: detalle

- Valor, motivo, fecha y hora en que se pidió, plazo y número completo del caso, que es el del correo.
- "Llamar" abre el teléfono con el número del cliente. Si no abre, lo avisa. Sin teléfono, no hay botón.
- "Copiar" deja la referencia de Wompi en el portapapeles y lo confirma. Si no se puede, lo avisa. Se ve también la transacción, que distingue dos cobros con la misma referencia.
- Cuántas veces ha reportado el cliente. En un reporte de no llegada, también cuántas veces han reportado al operador.

## REQ-AD-004: marcar como hecha

- Pide confirmación con el valor y dice que no se deshace. La nota es opcional, de hasta 500 caracteres, y advierte no escribir números de cuenta ni datos bancarios.
- Envía `POST /api/admin/refund-cases/:id/close` una sola vez por toque. Sin nota, no la envía.
- Al terminar, el detalle muestra el caso como lo devolvió la API. Si lo cerró otra persona, lo dice.
- Si falla, la confirmación sigue abierta con la nota, y se puede repetir.

## REQ-AD-005: invitaciones

- Con un celular colombiano válido, "Crear invitación" llama a `POST /api/admin/operator-invitations`.
- Muestra el código, hasta cuándo sirve y "Copiar código". Dice que el administrador debe enviarlo y que no se vuelve a mostrar.
- El código vive solo en la memoria de la pantalla.
- Los fallos se explican, incluido el límite de 20 invitaciones en 24 horas.

## Escenarios

```gherkin
Escenario: una devolución pasó el plazo
  Dado un caso pendiente con fecha máxima 23 de diciembre
  Cuando el administrador abre la app el 24 de diciembre
  Entonces el caso dice "Pasó el plazo"

Escenario: cerrar con nota
  Dado el detalle de un caso pendiente
  Cuando toca "Marcar como hecha", escribe una nota y confirma
  Entonces la app envía la nota y el caso queda como "Devuelta"

Escenario: otra persona lo cerró antes
  Dado un caso que otro administrador ya cerró
  Cuando confirma el cierre
  Entonces ve que ya estaba marcado, con la nota de la otra persona

Escenario: invitar a un operador
  Dado un celular válido
  Cuando toca "Crear invitación"
  Entonces ve el código y puede copiarlo
```
