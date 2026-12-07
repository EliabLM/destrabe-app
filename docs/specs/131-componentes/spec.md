# Spec — 131: componentes comunes y de dominio del Design

## Requisitos

- **REQ-CO-001 Button.** Siete variantes (principal, oscuro, secundario, contorno, fantasma, destructivo y destructivo de contorno) y tamaños 56, 48, 44 e icono. Presionado y foco se ven; deshabilitado y cargando no responden al toque. Cargando muestra un indicador y se anuncia como ocupado.
- **REQ-CO-002 Input.** Etiqueta arriba, ayuda o error debajo (el error reemplaza a la ayuda), prefijo opcional (`+57`, `$`), área de texto, contador `n/máximo` que no corta el texto, y estado deshabilitado.
- **REQ-CO-003 Selección.** Checkbox y Switch informan si están marcados y avisan el cambio; deshabilitados (y el Switch mientras guarda) no responden. ToggleGroup tiene siempre una opción elegida.
- **REQ-CO-004 StatusBadge.** Etiqueta y color salen del mapa de `src/lib/status.ts`, para servicio y pago. Un estado desconocido se muestra tal cual, en neutro.
- **REQ-CO-005 Card y Alert.** Card agrupa contenido y, con `onPress`, es un botón. Alert es un aviso dentro de la pantalla (información, aviso, error, éxito, neutro) con acción opcional.
- **REQ-CO-006 AlertDialog.** Título, texto y botón de confirmar; con `onCancel`, también cancelar. El botón atrás de Android cancela (o confirma si es un aviso de un solo botón). Mientras confirma, no se puede cancelar ni confirmar otra vez.
- **REQ-CO-007 Capas y estados.** Sheet es una hoja inferior que se cierra al tocar fuera o con atrás, salvo que esté bloqueada. Toast se quita solo a los 4 s. Skeleton se anuncia como «Cargando». EmptyState muestra icono, título, texto y acción opcional.
- **REQ-CO-008 ServiceCard.** Tipo («Avería» o «Traslado»), estado, descripción, lugar y fecha. Se puede ocultar el lugar, cambiar el texto de la fecha y añadir contenido al pie.
- **REQ-CO-009 QuoteCard.** Muestra el importe que recibe (no decide qué importe ve cada rol ni calcula comisiones), minutos, vehículo, placa y nota. Sin estrella. «Aceptar» solo si recibe `onAccept`; mientras acepta no responde.
- **REQ-CO-010 MapPicker.** Propone el GPS, deja elegir en el mapa y volver al GPS. Muestra «Buscando su ubicación…», un aviso si no hay ubicación y un marcador de posición si falta el token. Trato de usted.
- **REQ-CO-011 Estilo y pruebas.** Solo clases de NativeWind, sin estilos en línea. Cada componente tiene pruebas de lo que se ve y se hace, con React Native Testing Library.

## Escenarios

- Dado un botón cargando, cuando la persona lo toca, entonces no pasa nada.
- Dado un diálogo de confirmación, cuando toca «Cancelar», entonces se cancela y no se confirma; cuando toca el botón de confirmar, al revés.
- Dado un Traslado en una ServiceCard, entonces se lee «Traslado», no «Transfer».
- Dada una QuoteCard con importe 85500, entonces se lee `$85.500` y ningún otro importe.
- Dado un teléfono sin permiso de ubicación, cuando se abre MapPicker, entonces se pide marcar el punto en el mapa.
