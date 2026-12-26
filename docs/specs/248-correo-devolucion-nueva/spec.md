# Spec — 248: avisar por correo de cada devolución nueva

**Basado en:** `docs/proposals/248-correo-devolucion-nueva/proposal.md` · **Capability:** `refund-notice` (nueva)

## REQ-CD-001: el contenido

- El asunto y el texto llevan el número del caso (`RefundCase.id`) y ningún otro dato del servicio: ni nombre, teléfono, dirección, valor o motivo.
- La petición a Resend lleva solo remitente, destinatario, asunto y texto.

## REQ-CD-002: cuándo se envía

- Un proceso de fondo revisa cada 30 segundos, y al arrancar, los casos `PENDING` sin aviso, sin importar qué los creó.
- Un caso cerrado (`DONE`) antes del envío no genera correo.
- Un caso avisado no se vuelve a avisar. Dos pasadas simultáneas no envían dos correos.
- Cada petición lleva una clave de idempotencia por caso, que Resend respeta durante 24 horas.

## REQ-CD-003: fallos y reintentos

- La cancelación responde igual y el caso existe aunque el correo falle.
- Hay un máximo de 6 intentos. Después de cada fallo se espera 1, 5, 30, 120 y 720 minutos.
- El conteo y la hora del siguiente intento están en la base: un reinicio no los pierde.
- Al agotar los intentos queda una línea de error en el log y no se intenta más.
- Un caso que falla no impide avisar los demás.

## REQ-CD-004: configuración

- `RESEND_API_KEY`, `REFUND_NOTICE_FROM` y `REFUND_NOTICE_TO` son variables de entorno. Una variable vacía cuenta como ausente.
- Con llave y sin remitente o destinatario, el backend no arranca y nombra la variable, sin mostrar valores.
- Sin llave, cada caso deja una sola línea `refund_case_notice` en el log con su número y no se llama a Resend.
- El log no lleva la llave, el destinatario ni la respuesta de Resend.

```gherkin
Escenario: Resend falla y se recupera después de un reinicio
  Dado un caso pendiente y Resend caído
  Cuando corre el proceso
  Entonces el caso sigue sin aviso, con un intento contado
  Y antes de un minuto no se vuelve a intentar
  Cuando el backend se reinicia y ya pasó un minuto
  Entonces se envía un correo y el caso queda avisado
```
