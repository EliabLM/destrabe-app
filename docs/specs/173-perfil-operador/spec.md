# Spec — 173: no pedir otra vez el perfil a un operador que ya lo tiene

**Issue:** #173 · **Tipo:** fix

## Qué falla

"Tu rol" consulta si el operador ya tiene perfil. Si la consulta falla, la app lo trata como si no lo tuviera: el operador llena el formulario otra vez y el servidor responde que ya tiene uno. Para entrar debe cerrar la app y abrirla.

## Comportamiento esperado

- Si la consulta falla, la pantalla lo dice y deja reintentar, sin ofrecer el formulario.
- El formulario se ofrece cuando el servidor responde sin perfil.
- Si al crear el perfil el servidor responde `PROFILE_ALREADY_EXISTS`, el operador entra a sus pestañas. Se conserva el perfil guardado, no lo que acaba de escribir.

## Escenarios

```gherkin
Escenario: falla la consulta
  Dado un operador en "Tu rol"
  Cuando GET /api/me no responde o responde con error
  Entonces la pantalla dice que no pudo verificar el perfil
  Y ofrece Reintentar, no Continuar

Escenario: reintento con perfil
  Dado el escenario anterior
  Cuando reintenta y el servidor responde con perfil
  Entonces entra a sus pestañas

Escenario: reintento sin perfil
  Dado el escenario de la consulta fallida
  Cuando reintenta y el servidor responde sin perfil
  Entonces puede continuar al formulario

Escenario: el perfil ya existía
  Dado un operador en el formulario
  Cuando lo envía y el servidor responde PROFILE_ALREADY_EXISTS
  Entonces entra a sus pestañas
```
