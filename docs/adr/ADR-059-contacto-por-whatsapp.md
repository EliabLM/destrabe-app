# ADR-059: el operador reportado escribe a Destrabe por WhatsApp

**Fecha:** 25 de diciembre de 2026 (#250; #249 lo agrega a Mis devoluciones)
**Estado:** Aceptado
**Aplica a:** `app/src/lib/support.ts`, `app/src/components/SupportButton.tsx`, `NoShowNotice.tsx`, la variable `EXPO_PUBLIC_SUPPORT_WHATSAPP` y `.github/workflows/apk-demo.yml`

## Contexto

Un reporte de no llegada cancela el servicio sin aprobación previa (ADR-058). El operador necesita poder aclararlo, y la app no tenía ningún canal de contacto.

## Decisión

- **"Escribir a Destrabe" abre `https://wa.me/<número>`** con un mensaje que ya trae el id del servicio reportado, para que quien responda lo encuentre. Desde Mis devoluciones (ADR-061) se abre sin mensaje. Si WhatsApp no abre, el botón muestra el número.
- **El número sale de `EXPO_PUBLIC_SUPPORT_WHATSAPP`**, con código de país. Se aceptan espacios, guiones y `+`, y se exigen de 11 a 15 dígitos: un móvil colombiano sin el 57 tiene 10 y abriría otro número.
- **Sin un número válido no aparecen el botón ni la invitación a escribir.** El motivo del reporte se ve igual.
- El mensaje no lleva el nombre ni el teléfono de nadie.

## Consecuencias

- La variable queda dentro del APK al compilar. Cambiar el número exige compilar otra vez.
- El APK de demo la toma de la variable de Actions del mismo nombre. No es un secreto: el número se ve al abrir el chat.
- Mientras nadie configure el número, el operador reportado no tiene cómo escribir desde la app.

## Alternativas descartadas

- Un número fijo en el código: el repo es público y cambiarlo exigiría un PR.
- Entregar el número desde la API: evitaría compilar otra vez, a cambio de una ruta y una variable más en el backend para dos botones.
