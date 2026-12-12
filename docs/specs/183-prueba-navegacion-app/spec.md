# Spec — 183: mover a la app la prueba de navegación del alta de operador

**Issue:** #183 · **Tipo:** chore

## Qué cambia

`backend/__tests__/operatorInvitation.navigation.test.ts` comprueba la navegación de la app desde las pruebas del backend e importa los navegadores JSX con tres `// @ts-expect-error`. La prueba pasa a `app/__tests__/` (Jest) y la del backend se borra. No cambia el código de producción.

## REQ-183-001: los dos casos viven en la app

```gherkin
Escenario: falta el perfil de operador
  Dado un operador con sesión y profileReady en false
  Entonces RootNavigator muestra el onboarding

Escenario: ya existe el perfil de operador
  Dado un operador con sesión y profileReady en true
  Entonces RootNavigator muestra las pestañas del operador
```

## REQ-183-002: el backend queda sin la prueba

No quedan los tres `// @ts-expect-error` y las pruebas del backend no importan módulos JSX de la app.
