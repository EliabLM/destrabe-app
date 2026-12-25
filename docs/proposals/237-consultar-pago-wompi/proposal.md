# Propuesta — 237: consultar el pago en Wompi al volver y antes de vencer el plazo

**Issue:** #237 · **Spec padre:** #227 · **Rama:** `feature/237-consultar-pago-wompi`

## Por qué

Hoy solo el aviso de Wompi confirma un pago. Si su primera entrega falla, Wompi reintenta a los 30 minutos, 3 horas y 24 horas, y el plazo para pagar es de 10 minutos (ADR-050). Un cliente que pagó perdería al operador y su cobro quedaría por devolver.

## Qué encontramos en la documentación de Wompi

- `GET /v1/transactions/{id}` devuelve una transacción. Solo responde con la llave privada (`prv_test_` o `prv_prod_`) como `Authorization: Bearer`; con la pública o sin llave responde 404. Sandbox en `https://sandbox.wompi.co/v1`, producción en `https://production.wompi.co/v1`.
- El Web Checkout acepta `redirect-url` y, al terminar, lleva al navegador a esa dirección con `?id=<transacción>`. Wompi advierte que la redirección no sirve para validar el pago.
- La búsqueda por referencia (`GET /v1/transactions?reference=…`) no aparece en las páginas públicas que leímos; su referencia de API no abrió. Se usa solo cuando no se conoce la transacción, y se comprueba en el sandbox real (#242).

## Qué cambia

- El checkout lleva `redirect-url` a una página del backend con la referencia del intento en la ruta. Al llegar, el backend consulta en Wompi la transacción que nombra el navegador, con la llave privada, y aplica el resultado como un aviso. Lo que trae el navegador solo dispara la consulta: el estado, el valor y la referencia salen de Wompi.
- Un barrido aparte consulta, por referencia, los intentos abiertos cuyo plazo no ha vencido.
- Cada intento se consulta como máximo una vez cada pocos segundos, así que ni la página ni el barrido saturan a Wompi.
- El barrido que libera al operador no espera a Wompi. Si Wompi no responde, el servicio se libera a tiempo y un cobro aprobado que se conozca después queda por devolver (ADR-051).
- `WOMPI_PRIVATE_KEY` pasa a ser obligatoria con `PAYMENT_GATEWAY=wompi`, del mismo ambiente que las otras tres.

## Alternativas descartadas

- Una ruta autenticada que la app llame al volver: la app no sabe cuándo termina el checkout en Android (ADR-034) y no recibe el `id` de la transacción.
- Esperar a Wompi antes de liberar al operador: si Wompi no responde, el operador seguiría atado.
- Consultar solo por referencia: depende de un endpoint que no está en la documentación pública.

## Fuera de alcance

Pantallas (#238, #239), la prueba en el sandbox real (#242) y gestionar devoluciones (#228).

## Rollback

Migración aditiva (columna nula `PaymentAttempt.checkedAt`). Volver a la imagen anterior: los checkouts nuevos no traen `redirect-url` y la página de retorno responde 404; los avisos siguen funcionando.
