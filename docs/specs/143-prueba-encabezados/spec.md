# Spec: estabilizar `security.headers.test.ts` (#143)

## Qué falla

La prueba de `X-Request-Id` comprueba que un id entrante inválido se reemplaza con `not.toContain('bad')`. El reemplazo es un UUID aleatorio en hexadecimal, que a veces contiene «bad». Entonces la prueba falla aunque el middleware se comporte bien.

## Comportamiento esperado

- La prueba no depende de valores aleatorios: `randomUUID` devuelve un id fijo que contiene «bad», el caso que fallaba.
- El reemplazo se verifica por igualdad con el id generado, no por el texto que no debe aparecer.

## Escenarios

- Petición sin `X-Request-Id` → la respuesta lleva el id generado.
- Petición con un id seguro (`traefik-abc.123`) → la respuesta lo repite.
- Petición con un id inválido (`bad id\twith spaces`) → la respuesta lleva el id generado, aunque este contenga «bad».

## Fuera de alcance

Cambiar los encabezados de seguridad o el middleware: solo cambia la prueba.
