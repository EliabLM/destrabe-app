# Propuesta — 21: aviso de privacidad, términos de uso y borrado de cuenta

**Issue:** #21 (DCC-14) · **Rama:** `feature/21-privacidad-terminos-borrado` · **Depende de:** #15, #18 (cerrados)

## Por qué

Con el registro abierto la app trata el teléfono y la ubicación de terceros. La Ley 1581 de 2012 y el Decreto 1377 de 2013 (compilado en el Decreto 1074 de 2015) piden autorización previa, expresa e informada y una política de tratamiento. Google Play pide además una política de privacidad pública y una forma de borrar la cuenta (DES-A36, DES-A21).

## Qué cambia

- Dos textos en `docs/legal/`: aviso de privacidad y términos de uso. **Son un borrador genérico** que Eliab debe revisar (con un abogado antes de uso comercial); cada uno lo dice en su primera línea.
- El backend los sirve en HTML simple en `GET /legal/privacidad` y `GET /legal/terminos`, sin sesión, para tener una URL pública.
- El usuario guarda `termsVersion` y `termsAcceptedAt`. Un teléfono nuevo no puede completar el registro (verificar el OTP) sin aceptar la versión vigente.
- La app muestra una casilla de aceptación no premarcada, con enlaces a los textos, antes de pedir el OTP, y una pantalla "Cuenta" (cliente y operador) con los textos y el botón "Eliminar mi cuenta" con confirmación.
- `DELETE /api/me` anonimiza al usuario en lugar de borrarlo: conserva servicios, cotizaciones y pagos (DCC-08, `onDelete: Restrict`).

## Alternativas descartadas

- Flag: sin feature flags (decisión de Eliab, 6-dic).
- `deleteUser` de Better Auth: borra la fila y falla con servicios o pagos (P2003). Se anonimiza.
- Guardar la aceptación con una llamada aparte después del registro: dejaría una ventana con la cuenta creada sin aceptación.

## Fuera de alcance

Revisión jurídica, registro de bases de datos ante la SIC, purga automática de ubicaciones antiguas (MVP). Los textos usan marcadores `[NOMBRE]` y `[CORREO]` hasta que Eliab los complete.

## Rollback

Revertir el PR. La migración solo agrega columnas opcionales a `User`.
