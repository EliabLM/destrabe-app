# ADR-017: códigos de acceso de la demo y de las pruebas

**Fecha:** 18 de noviembre de 2026 (#12, #55)
**Estado:** Aceptado
**Aplica a:** `backend/src/lib/otpDelivery.ts`, `backend/src/lib/plivo.ts`, `backend/src/lib/smsGuard.ts`, `backend/src/lib/auth.ts` y las variables `OTP_*` de `backend/src/lib/env.ts`

## Contexto

Hace falta entrar a la demo publicada sin enviar SMS, y probar en local con un código conocido. Un código fijo en producción abriría cualquier cuenta de la lista.

## Decisión

Hay dos mecanismos separados:

| Variables                            | Dónde vale               | Código                        | Límites de envío |
| ------------------------------------ | ------------------------ | ----------------------------- | ---------------- |
| `OTP_TEST_NUMBERS` y `OTP_TEST_CODE` | Solo fuera de producción | Fijo                          | No cuentan       |
| `OTP_LOG_NUMBERS`                    | También en producción    | Al azar, se escribe en el log | Sí cuentan       |

- Con `OTP_TEST_*` definidas, producción no arranca.
- En producción nunca se escribe en el log el código de un número que no esté en `OTP_LOG_NUMBERS`.
- En producción sin Plivo, los demás números reciben 403 antes de generar el código. Si aun así se llega al envío, falla sin mostrar el código.
- Fuera de producción y sin Plivo, el código va al log para poder desarrollar.

## Consecuencias

- El código va en los campos `demoCode` y `devCode`. El logger oculta `otp` y `phone`, así que con esos nombres no se podría leer ([ADR-018](./ADR-018-datos-fuera-del-log.md)).
- Quien lea los logs puede entrar con un número de la demo mientras el código esté vigente. Se acepta porque solo el dueño los ve.
- Uso diario: [`otp-demo.md`](../runbooks/otp-demo.md).
