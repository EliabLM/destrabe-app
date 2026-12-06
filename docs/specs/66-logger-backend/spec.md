# Spec — 66: logger JSON en todos los módulos del backend y `LOG_LEVEL`

**Issue:** #66 (incluye los puntos 2 y 3 de #71) · **Capability:** `backend-logging`

## Qué cambia

Tras #65 quedan `console.*` en el backend. Todos pasan al logger de `lib/logger.ts` (con `logger.child({ module })`), con campos en lugar de texto armado, y el nivel se configura con `LOG_LEVEL`.

## REQ-LG-001: `LOG_LEVEL`

- Valores: `fatal|error|warn|info|debug|trace|silent`. Por defecto `info`; `silent` si `NODE_ENV=test` y no se define.
- `parseEnv` rechaza cualquier otro valor. `logger.ts` usa ese nivel.
- Se documenta en `backend/.env.example` y en `docs/runbooks/operacion-backend.md`.

```gherkin
Escenario: nivel válido, inválido y ausente
  Cuando LOG_LEVEL=debug entonces env.LOG_LEVEL es "debug"
  Cuando LOG_LEVEL=verbose entonces parseEnv lanza error
  Cuando LOG_LEVEL falta entonces es "info" (en pruebas, "silent")
```

## REQ-LG-002: módulos sin `console`

`git grep "console\." backend/src` solo muestra `scripts/`.

- `notifyClient`: evento JSON `{ event, serviceId, userId }`.
- `smsGuard`: avisos `warn` con el teléfono enmascarado (campos `phoneMasked`, nunca el número completo).
- `featureFlagsConfig`: el aviso por defecto sale por el logger.
- `serviceExpiry.job`: el fallo del barrido sale como `error` con `event: service_expiry_failed` y el error serializado.
- `bootstrap`: sin cambios de formato (ya usa el logger); su prueba comprueba el logger y no `console.log`.
- `plivo` (#68 ya fusionado): la línea de la demo es `info` con `phoneMasked` y `demoCode`; la de desarrollo, igual. No se usan campos que el logger redacta (`otp`, `phone`). El teléfono completo no aparece y el código de un número fuera de `OTP_LOG_NUMBERS` nunca se registra.

## REQ-LG-003: el apagado espera el barrido en curso

- `ServiceExpirySweeper.stop()` cancela el intervalo y devuelve una promesa que se resuelve cuando termina el barrido en curso (o ya, si no hay).
- `RunningServer.close()` espera esa promesa antes de cerrar el servidor.

```gherkin
Escenario: barrido en curso al apagar
  Dado un barrido que tarda
  Cuando se llama a stop()
  Entonces la promesa no se resuelve hasta que el barrido termina
```
