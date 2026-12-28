# ADR-027: sin aceptar los términos no se crea la cuenta

**Fecha:** 6 de diciembre de 2026 (#21)
**Estado:** Aceptado
**Aplica a:** los hooks de `/phone-number/verify` en `backend/src/lib/auth.ts` y `TERMS_VERSION` en `shared/src/legal.ts`. En la app, `PhoneScreen`, `app/src/lib/legal.ts` y `app/src/lib/apiAuth.ts`

## Contexto

La Ley 1581 de 2012 pide autorización previa para tratar el teléfono y la ubicación.

## Decisión

Al verificar el código de un teléfono nuevo, la app envía la versión de los términos que la persona aceptó. Si no es la vigente, el backend responde 400 `TERMS_NOT_ACCEPTED` antes de gastar el código y de crear el usuario. Luego guarda la versión y la fecha.

La app pide marcar una casilla antes de enviar el código. La casilla nunca viene marcada.

## Consecuencias

- `otpVerify` envía siempre la versión con la que se compiló la app, porque a esa pantalla solo se llega con la casilla marcada. Otra forma de llegar debe pedir la aceptación antes.
- Si `TERMS_VERSION` cambia en el backend, las apps ya instaladas reciben 400 `TERMS_NOT_ACCEPTED` al registrar un teléfono nuevo, hasta que se actualicen.
- A quien ya tiene cuenta no se le exige la versión: cambiar `TERMS_VERSION` no lo obliga a aceptar otra vez. Como la app la envía siempre, cada ingreso con la versión vigente vuelve a guardar la versión y la fecha, así que la fecha no es la de la primera aceptación.
- #298 subió la versión a `2026-12-28` por el aviso de fotos y vehículo. Quien ya tiene cuenta no vuelve a aceptar: el aviso rige desde su fecha y se avisa en el apartado de vigencia.
- El campo se llama `acceptedTermsVersion` porque Better Auth rechaza un campo con el nombre de una columna del usuario.

## Alternativa descartada

Guardar la aceptación en otra llamada después del registro: habría cuentas creadas sin aceptación.
