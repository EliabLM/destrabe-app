# ADR-039: las pruebas de pantalla simulan la red, no las funciones de la API

**Fecha:** 7 de diciembre de 2026 (#130, #132)
**Estado:** Aceptado
**Aplica a:** `app/__tests__/helpers/` y `app/__tests__/**/*.test.tsx`

## Contexto

Una prueba que reemplaza las funciones `api*.ts` no ve si la ruta, las cabeceras o el manejo del 401 están mal.

## Decisión

- **`fakeApi` cambia el adaptador de axios.** Las funciones `api*.ts` y sus interceptores corren de verdad, y una petición no prevista hace fallar la prueba. También se reemplazan los módulos nativos que no existen en Jest.
- **Jest espera 30 segundos por prueba y 5 por cada búsqueda.** En el CI, sin caché, la primera prueba de cada archivo compila lo que usa y pasa de los límites normales.
- **La pantalla del código no usa relojes falsos.** Con ellos Jest se queda colgado. La prueba adelanta `Date.now` y espera el siguiente segundo real.

## Consecuencias

- Bajar los tiempos de espera puede hacer fallar el CI aunque en local pase.
- Otras pantallas sí usan `jest.useFakeTimers`.

Los comandos y lo que cubre cada herramienta están en [la estrategia de pruebas](../testing/estrategia.md).
