# Spec — 175: Logo definitivo

Reemplaza el "logo provisional" de REQ-SIS-001 (#138).

## Requisitos

- **REQ-LOGO-001 Icono.** La app declara `app/assets/icon.png`, de 1024 × 1024 y sin transparencia.
- **REQ-LOGO-002 Android.** El icono adaptable usa `adaptive-icon.png` como primer plano y `adaptive-icon-monochrome.png` para el icono con tema, sobre el amarillo de la marca.
- **REQ-LOGO-003 Arranque nativo.** Muestra `splash-icon.png` a 120 de ancho sobre el asfalto.
- **REQ-LOGO-004 Arranque e ingreso.** El cuadro amarillo lleva la marca en lugar del camión, en asfalto y al 60 % del lado del cuadro. El nombre no cambia.

## Escenarios

- Dado el proyecto, cuando se ejecuta `expo prebuild` para Android, entonces genera el icono, el adaptable con su capa monocroma y la imagen de arranque.
- Dada la app validando la sesión, entonces ve la marca y "Destrabe".
- Dada una persona sin sesión, cuando abre la app, entonces ve la marca y "Destrabe" en el ingreso.
