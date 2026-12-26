# ADR-036: los componentes de la app viven en el repo

**Fecha:** 7 de diciembre de 2026 (#130, #131)
**Estado:** Aceptado
**Aplica a:** `app/src/components/ui/` y `app/src/components/ServiceCard.tsx`

## Contexto

El Design pide botones, campos, diálogos, hojas y avisos propios. El `Alert.alert` de React Native no se puede ajustar al Design.

## Decisión

Los componentes siguen a react-native-reusables, que no es una librería: son archivos copiados al repo. Las hojas inferiores y los avisos breves no existen ahí y son propios. Para casillas, interruptores, diálogos y hojas bastan `Pressable` y `Modal`, sin más paquetes.

Para quien usa lector de pantalla o no distingue los colores:

- **En `Alert`, el rol va en el texto y no en el contenedor.** En el contenedor taparía el botón del aviso.
- **En `Checkbox` con enlaces, la casilla y el texto van separados**, para poder llegar a cada enlace.
- **`StatusBadge` lleva siempre el texto del estado**, además del color.

## Consecuencias

- Una actualización de react-native-reusables no llega sola: se copia a mano.
- Una confirmación usa `AlertDialog`, no `Alert.alert`. Si el segundo botón abre otra pantalla, lleva `onDismiss` para que atrás solo cierre.
- Un formulario corto con teclado va en `Sheet`.
- Una `ServiceCard` con botones no lleva `onPress`. Con `onPress` toda la tarjeta es un botón, y quedaría un botón dentro de otro.
- `Toast` se quita solo a los 4 segundos. Por eso un fallo nunca va ahí: va en `Alert`, `AlertDialog` o `EmptyState`, o bajo su campo en `Input`, que no desaparecen solos.

## Alternativa descartada

Instalar los demás paquetes `@rn-primitives/*` o una librería de avisos: dependencias nuevas para algo que React Native ya permite.
