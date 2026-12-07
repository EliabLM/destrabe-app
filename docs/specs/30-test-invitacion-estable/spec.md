# Spec: estabilizar `operatorInvitation.test.ts` (#30)

## Qué falla

El issue reporta timeouts de 10 s intermitentes, también sobre `main`. No se reprodujo: 32 ejecuciones locales y unas 60 del CI pasaron (ver el PR). El test sí depende de la hora real (`Date.now()` para sesiones y vencimientos), y el servicio usa `new Date()` para vencimiento y límites.

## Comportamiento esperado

- El archivo no depende de la hora real: usa un reloj fijo (solo `Date`, con `vi.useFakeTimers({ toFake: ['Date'] })`).
- El vencimiento es exacto: a `expiresAt` la invitación es inválida; 1 ms antes se canjea.

## Escenarios

- Invitación emitida en `T`: `expiresAt = T + 24 h`.
- Canje en `expiresAt` → `invalid`; canje en `expiresAt - 1 ms` → `redeemed`.
- Los demás casos (canje concurrente, límites, rollback) no cambian de resultado.

## Fuera de alcance

Aislar el archivo en un schema o base propios (los `TRUNCATE`, el DDL y el trigger global chocan si dos ejecuciones comparten base). Queda como nota en el PR.
