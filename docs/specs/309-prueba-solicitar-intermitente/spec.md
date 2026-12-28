# 309 · «Solicitar» y la reducción de fotos, sin carrera entre renders

## Qué falla

La prueba «Solicitar» espera mientras se reduce una foto (`NewServiceScreen.test.tsx`) falla de forma intermitente: `expect(submit()).toBeEnabled()` recibe el botón deshabilitado justo después de que aparece «Foto 1».

Causa: `PhotoAdder` agrega las fotos y pone `busy` en falso en el mismo tick, pero avisa a la pantalla con un `useEffect`, un render después. Durante ese render la foto ya se ve y «Solicitar» sigue bloqueado.

## Comportamiento esperado

La pantalla se entera de que la reducción terminó en el mismo render en que aparece la foto. La prueba no depende de tiempos ni de dónde caiga el sondeo.

## Escenarios

- Mientras se reduce una foto, `PhotoAdder` avisa `onBusyChange(true)` y «Solicitar» está bloqueado.
- Al terminar, `onBusyChange(false)` se avisa antes que `onAdd`, de modo que foto y botón cambian juntos.
- Si la reducción falla, `onBusyChange(false)` también se avisa.
- Repetida 20 veces seguidas, la prueba de pantalla no falla.
