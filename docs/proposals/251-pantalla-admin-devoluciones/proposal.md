# Propuesta — 251: pantalla de administrador para las devoluciones

**Issue:** #251 · **Spec padre:** #228 · **Rama:** `feature/251-pantalla-admin-devoluciones`

## Por qué

La API ya entrega los casos de devolución al administrador y los cierra (#247), pero la app le dice "Use el panel de administración", que no existe. Sin pantalla, una devolución solo se puede hacer y registrar a mano.

## Qué cambia

- La cuenta de administrador abre una sección con dos pestañas: Devoluciones e Invitaciones.
- Devoluciones: listas de pendientes y hechas, con aviso en las que pasaron el plazo.
- Detalle del caso: valor, motivo, fechas, teléfono para llamar y referencia de Wompi para copiar.
- "Marcar como hecha" pide confirmación y admite una nota, que advierte no escribir datos bancarios.
- Invitaciones: la app emite la invitación con la API que ya existe (ADR-028) y muestra el código para copiarlo.

## Alternativas descartadas

- Dejar las invitaciones por fuera: el issue las pide en la misma sección y la app no tenía dónde emitirlas.
- Enviar el código por SMS: el backend no lo hace, y agregarlo cambia la API y suma costo por mensaje.
- Agregar un número corto a cada caso: pide una migración y cambiar el correo de #248.

## Fuera de alcance

Cambios en la API, devolver el dinero desde la app y el historial de invitaciones.

## Rollback

Solo cambia la app. Volver a la versión anterior no toca datos ni la API.
