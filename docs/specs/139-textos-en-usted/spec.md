# Spec — 139: Textos en usted y avisos de error del operador

Spec de origen: #129, historias 11 y 64. Suma los dos comentarios del issue (Refs #137).

## Requisitos

- **REQ-TXT-001 Usted.** Ningún texto que lee el usuario trata de tú: app, permiso de ubicación, SMS del código, mensajes del backend y textos legales. Excepción: la pantalla "Tu rol", fuera de las historias 50 a 59.
- **REQ-TXT-002 Vocabulario.** Ningún texto visible usa "Transfer", "Patente" u "Ofertas". El tipo interno sigue siendo `TRANSFER`. Los mensajes genéricos no dicen "error" (reglas de redacción del equipo).
- **REQ-TXT-003 Guardia.** Una prueba del CI (`app/__tests__/textos.usted.test.ts`) falla si vuelve un texto en tú o una de esas palabras.
- **REQ-LEG-139 Legales.** Términos de uso y aviso de privacidad en usted y con los colores y la tipografía de la app, sin cargar nada de terceros. No cambia el contenido jurídico ni la versión (`TERMS_VERSION`).
- **REQ-AVI-001 Avisos del operador** (tablero O13). Cuando algo falla se ve el `Alert` de error del sistema, con `role="alert"`, junto a lo que falló, con qué pasó y qué hacer. Se quita al reintentar o al salir bien. Las confirmaciones siguen en el aviso breve.
- **REQ-AVI-002 Carga a pantalla completa.** Puede seguir con `EmptyState`; al reintentar se limpia y se ve la carga.

## Escenarios

- Dado un operador sin red, cuando cambia su disponibilidad, entonces ve "No se cambió su disponibilidad. Revise su internet e inténtelo de nuevo." y al reintentar con red el aviso desaparece.
- Dado un fallo al actualizar los servicios cercanos, entonces la lista se conserva con un aviso y "Reintentar", que lo quita.
- Dado un fallo al enviar una cotización, crear el perfil o completar el servicio, entonces el aviso queda junto al botón y se quita al reintentar.
- Dada una sesión vencida, entonces el mensaje es "Su sesión expiró. Inicie sesión de nuevo.".
- Dado alguien que abre `/legal/terminos`, entonces lee el texto en usted.
