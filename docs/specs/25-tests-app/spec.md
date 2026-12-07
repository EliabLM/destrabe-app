# Spec — 25: pruebas propias de la app

**Issue:** #25 (parte 3 de 3) · **Tipo:** chore

## Qué cambia

Las pruebas de `servicesPager` y `authStore` viven en `backend/__tests__/` (con nombres `*.mobile.*`) y la app no tiene carpeta de pruebas propia. Además, el valor por defecto de la URL de la API en la app es `http://localhost:3001`, pero el backend usa el puerto 3000.

## REQ-TA-001: la app tiene sus pruebas y CI las corre

Las pruebas de `servicesPager` y `authStore` se mueven a `app/__tests__/` y la suite de Vitest de la raíz (`npm test`, que ejecuta el CI) incluye `app/__tests__/**/*.test.ts`.

```gherkin
Escenario: la suite de la app se descubre
  Cuando se ejecuta npx vitest run app/__tests__
  Entonces se ejecutan las pruebas de servicesPager y authStore
Escenario: CI
  Cuando corre npm test
  Entonces incluye las pruebas de app/__tests__
```

## REQ-TA-002: URL de la API por defecto

Sin `EXPO_PUBLIC_API_URL`, la app apunta a `http://localhost:3000` (el puerto del backend), tanto en el cliente HTTP como en los enlaces legales de `PhoneScreen`.

```gherkin
Escenario: sin variable
  Dado EXPO_PUBLIC_API_URL sin definir
  Entonces la baseURL del cliente es http://localhost:3000
Escenario: con variable
  Dado EXPO_PUBLIC_API_URL=https://api.example.com
  Entonces la baseURL es https://api.example.com
```
