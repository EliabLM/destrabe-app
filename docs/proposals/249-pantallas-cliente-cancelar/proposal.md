# Propuesta — 249: pantallas del cliente para cancelar, reportar y ver su devolución

**Issue:** #249 · **Spec padre:** #228 · **Rama:** `feature/249-pantallas-cliente-cancelar`

## Por qué

El backend ya cancela un servicio pagado (#243), recibe el reporte de que el operador no llegó (#245) y abre un caso por cada devolución (#246). La app no usa nada de eso: con la reserva pagada, el cliente no tiene cómo cancelar, y si se le debe dinero no ve cuánto ni para cuándo.

## Qué cambia

- El servicio pagado muestra cuánto queda para cancelar con devolución y desde qué hora se puede reportar al operador.
- Cancelar pregunta antes y dice si hay devolución. Si la regla cambió mientras la persona decidía, avisa y vuelve a preguntar.
- El servicio cancelado dice quién lo canceló, muestra la devolución y deja pedir otra grúa.
- "Mis devoluciones", en Cuenta, lista todas, también las de pagos tardíos o dobles.
- Al intentar eliminar la cuenta, dice cuánto se le debe.
- El backend agrega la fecha máxima, los casos en el detalle y el valor pendiente. Sin rutas nuevas ni migraciones.

## Alternativas descartadas

- Calcular la fecha máxima en la app: el administrador (#247, #251) necesita la misma fecha.
- Buscar el caso del servicio en `GET /api/me/refund-cases`: viene por páginas y habría que recorrerlas.

## Fuera de alcance

Pantallas del operador (#250) y del administrador (#251), cerrar devoluciones (#247), textos legales (#252) y dinero real.

## Rollback

Los campos nuevos son aditivos. La app nueva necesita este backend para mostrar las devoluciones, así que el backend se despliega primero.
