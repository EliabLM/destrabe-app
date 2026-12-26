# Propuesta — 248: avisar por correo de cada devolución nueva

**Issue:** #248 · **Spec padre:** #228 · **Rama:** `feature/248-correo-devolucion-nueva`

## Por qué

Una cancelación con devolución abre un caso (ADR-055), pero nadie se entera: solo queda una línea en el log. Al cliente se le promete un máximo de 3 días hábiles, así que el administrador necesita un aviso.

## Qué cambia

- Por cada caso pendiente, el administrador recibe un correo con el número del caso y nada más. Se envía con Resend.
- Lo envía un proceso de fondo que busca en la base los casos sin aviso. La cancelación no espera al correo ni falla con él.
- Un envío fallido se reintenta hasta 6 veces en unas 15 horas, también si el backend se reinicia.
- Sin llave configurada, el aviso queda en el log.
- Migración aditiva: la tabla `RefundCaseNotice`.

## Alternativas descartadas

- Enviar el correo dentro de la petición que cancela: la persona esperaría a Resend y un reinicio perdería el aviso.
- Que cada sitio que crea un caso encole el correo: #245 y #246 crean casos por otras vías y podrían olvidarlo.
- El SDK de Resend: es una sola petición HTTP, como con Plivo (ADR-030).

## Fuera de alcance

La lista y el cierre del administrador (#247), las pantallas (#249 a #251), los correos al cliente y la verificación del dominio de envío.

## Rollback

La imagen anterior ignora la tabla y deja de enviar correos. Al volver a esta versión, los casos que sigan pendientes y sin aviso lo reciben.
