# Design — 175: Logo definitivo

Sin cambios en el backend ni dependencias nuevas.

- Los PNG vienen del Design y se copian tal cual a `app/assets/`.
- `components/BrandMark.tsx` dibuja la marca con `react-native-svg`, que la app ya usa. Recibe el tamaño del cuadro completo de cada pantalla ya reducido: 29 en el arranque (cuadro de 48) y 24 en el ingreso (cuadro de 40).
- El color sale del token `primary-foreground`, no de un valor escrito en el componente.
- `app.json` no lee `global.css`: repite el amarillo y el asfalto, y una prueba compara los dos ([ADR-035](../../adr/ADR-035-estilos-con-nativewind.md)).
