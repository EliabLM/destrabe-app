# Spec — 132: ingreso con código según el Design

**Basado en:** `docs/proposals/132-ingreso-codigo/proposal.md`. Tableros C01 a C08 del Design.

## Requisitos

- **REQ-IN-001 Celular.** El prefijo `+57` es fijo y la persona escribe los 10 dígitos, que se ven como `300 482 1937`. Si pega o autocompleta el número con `+57`, no se repite el prefijo.
- **REQ-IN-002 Casilla.** Los términos de uso y el aviso de privacidad se aceptan con una casilla, sin marcar al abrir, con enlaces a los dos textos. Abrir un enlace no la marca.
- **REQ-IN-003 «Enviar código».** Deshabilitado hasta tener un celular colombiano completo y la casilla marcada.
- **REQ-IN-004 Datos incompletos.** El mensaje del número aparece al salir del campo con el número incompleto o al enviar desde el teclado; el de la casilla, al enviar desde el teclado sin marcarla. Cada mensaje se quita en cuanto su dato queda bien.
- **REQ-IN-005 Envío.** Mientras se envía se lee «Enviando código…» y no se puede repetir. Si falla, un aviso en la pantalla dice qué pasó y se puede reintentar.
- **REQ-IN-006 Código.** Muestra el número al que se envió y deja cambiarlo. «Verificar» se activa con los 6 dígitos. Mientras verifica se lee «Verificando…».
- **REQ-IN-007 Código incorrecto o vencido.** El mensaje va bajo el campo, el código se borra y se puede pedir otro. «Reenviar código» mantiene la espera de 60 s (REQ-ES-004): durante ella está deshabilitado y dice «Reenviar código en m:ss» (empieza en 1:00, p. ej. 0:42); al llegar a cero dice «Reenviar código» y se activa. Otros fallos (sin conexión, sesión) se muestran en un aviso y conservan lo escrito.
- **REQ-IN-008 Bienvenida.** Tras verificar, la ve el cliente que todavía no tiene perfil (no ha pedido servicios) y que no la ha visto en ese teléfono. Operador y administrador no la ven. «Ir al inicio» lleva a Mis servicios.
- **REQ-IN-009 Textos y estilo.** Trato de usted, sin emojis, componentes de `src/components/ui/` y sin estilos en línea.

## Decisiones (7-dic-2026, confirmadas por Diseño)

1. **«Enviar código» deshabilitado.** El tablero C02 lo mostraba activo con los mensajes de error; manda el issue. Los mensajes aparecen y se quitan como dice REQ-IN-004.
2. **«La primera vez».** El backend no dice si la cuenta es nueva y no se cambia: se usa la falta de perfil de cliente más una marca guardada en el teléfono (REQ-IN-008).

## Escenarios

- Dado un número completo sin la casilla marcada, entonces «Enviar código» está deshabilitado.
- Dado un número de 8 dígitos, cuando sale del campo, entonces lee que faltan datos; cuando completa los 10, el mensaje desaparece.
- Dado un fallo del envío, entonces lee el aviso, sigue en la pantalla y puede tocar «Enviar código» otra vez.
- Dado un código vencido, cuando toca «Verificar», entonces lee «El código venció. Pida uno nuevo.»
- Dado un código recién enviado, entonces el botón deshabilitado dice «Reenviar código en 1:00»; 18 s después, «Reenviar código en 0:42».
- Dado un cliente nuevo que ya vio la bienvenida, cuando vuelve a entrar en ese teléfono, entonces va directo al inicio.
