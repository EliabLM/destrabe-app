# Spec — 130: base visual del Design y pruebas de pantalla

## Requisitos

- **REQ-BV-001 Tokens.** Los colores, la tipografía, los radios y las sombras del Design están en la configuración global de estilos. El espaciado es la escala de Tailwind con `rem` de 16 px (pasos de 4 px). Cada color de texto sobre su fondo tiene contraste de 4,5:1 o más; el borde de los campos y el foco, 3:1 o más.
- **REQ-BV-002 Fuentes.** La app carga Archivo (600, 700, 800) e Inter (400, 500, 600) antes de mostrar la primera pantalla. Si la carga falla, la app abre igual con la fuente del sistema.
- **REQ-BV-003 Formato es-CO.** Un solo helper. Pesos sin decimales ni espacio (`$95.000`). Fechas: `Hoy · 3:42 p. m.` si es de hoy y `2-dic-2026` si no, en la hora del teléfono.
- **REQ-BV-004 Estados.** Un solo mapa de estado a etiqueta en español y variante de color. Servicio: Pendiente (warning), Cotizado (info), Activo (success), Completado (neutral), Cancelado (danger). Pago: Pago pendiente (warning), Pago confirmado (success), Pago rechazado (danger), Pago cancelado (neutral) y Pago reembolsado (neutral).
- **REQ-BV-005 Pruebas de pantalla.** `npm test -w @destrabe/app` corre Jest con jest-expo y React Native Testing Library. La API se simula en un solo archivo. El job «Checks rápidos» lo ejecuta.
- **REQ-BV-006 Una pantalla con tokens.** «Sin conexión» usa los tokens, las fuentes y un icono lucide, con los mismos textos y acciones.

## Escenarios

- Dada una sesión guardada sin red, cuando la persona toca «Reintentar» y la API ya responde, entonces la sesión se recupera.
- Dada la pantalla «Sin conexión», cuando la persona toca «Cerrar sesión», entonces se pide el cierre al servidor y se borra la sesión local.
- Dado un arranque con las fuentes todavía cargando, entonces se ve el indicador de carga; al terminar (bien o mal) se ve la app.
- Dado un servicio creado el 2 de diciembre de 2026, cuando el cliente abre «Mis servicios» otro día, entonces ve `2-dic-2026`.
- Dado un importe de 95000, entonces cualquier pantalla muestra `$95.000`.
- El workflow «APK demo» sigue en verde y el APK trae las fuentes.

## Cambios visibles

Además de «Sin conexión»: los importes pierden el espacio (`$ 50.000` pasa a `$50.000`) y la fecha de «Mis servicios» deja el formato `es-CL`.
