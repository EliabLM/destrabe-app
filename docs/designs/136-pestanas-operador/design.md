# Design — 136: navegación del operador con 4 pestañas

**Spec:** `docs/specs/136-pestanas-operador/spec.md`.

## D1 — Pestañas planas

`OperatorStack` pasa a ser `OperatorTabs` (`@react-navigation/bottom-tabs`, ya instalado). No hay pilas anidadas: ninguna pantalla del operador abre otra. Atrás en Android vuelve a Disponible (comportamiento por defecto).

## D2 — Barra propia

`src/components/TabBar.tsx` se pasa como `tabBar`. Las opciones de estilo de React Navigation son objetos; la barra propia permite usar solo clases de NativeWind y dibujar la píldora ámbar del Design bajo el icono elegido. Iconos lucide: `Power`, `List`, `Truck` y `User`.

## D3 — Encabezado

Se usa el de React Navigation con el título del Design. Las pantallas actuales repiten su título debajo; desaparece cuando #137 las rehaga.

## D4 — Cercanos

El intervalo pasa de `useEffect` a `useFocusEffect`. No se usa `usePolling`: no vuelve a consultar al mover el punto de búsqueda.

## D5 — Pruebas

`__tests__/screens/Navigation.test.tsx` monta `RootNavigator` con la sesión puesta y la API de `fakeApi`.
