# Propuesta — 238: pantallas del cliente para pagar la reserva

**Issue:** #238 · **Spec padre:** #227 · **Rama:** `feature/238-pagar-reserva-cliente`

## Por qué

El backend ya deja el servicio por confirmar y da 10 minutos para pagar la reserva, pero la app no lo cuenta. Antes de aceptar, el cliente solo ve el precio. Al pagar no ve cuánto tiempo le queda. Si el plazo vence, su solicitud vuelve a recibir cotizaciones y nadie se lo dice. Con la reserva pagada, tampoco ve a quién llamar.

## Qué cambia

- Cada cotización muestra "Reserva" y "Le paga al operador", y aceptar pide confirmación con el desglose.
- La pantalla "Pagar la reserva" tiene cuenta regresiva, estados de verificación, rechazo y plazo vencido, y permite cancelar sin costo.
- Con la reserva pagada, el detalle muestra nombre, teléfono, vehículo y placa del operador, el botón para llamarlo y cuánto pagarle.
- Mis servicios muestra el tiempo que queda y lleva directo a pagar.
- Un cobro que quedó por devolver se avisa en el detalle.
- El backend agrega campos a tres respuestas que ya existen. Sin endpoints ni migraciones.

## Alternativas descartadas

- Calcular la reserva en la app: repetiría la tasa del backend (ADR-012).
- Mostrar el resultado del pago según lo que diga el navegador: el estado sale del backend (ADR-034).

## Fuera de alcance

Consultar a Wompi al volver (#237), las pantallas del operador (#239), cancelar después de pagar y seguir la devolución (#249), y activar dinero real.

## Rollback

Los campos nuevos son aditivos. La versión anterior de la app los ignora. La versión nueva con la imagen anterior del backend no podría mostrar la reserva de cada cotización, así que el backend se despliega primero.
