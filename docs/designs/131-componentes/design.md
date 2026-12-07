# Design — 131: componentes comunes y de dominio del Design

**Spec:** `docs/specs/131-componentes/spec.md`.

## D1 — Sin dependencias nuevas

react-native-reusables son componentes copiados al repo. Para Checkbox, Switch, ToggleGroup, AlertDialog y Sheet bastan `Pressable` y `Modal` de React Native con sus roles de accesibilidad, así que no se instalan más paquetes `@rn-primitives/*` ni una librería de toasts.

## D2 — Declarativos

AlertDialog, Sheet y Toast se muestran con una prop (`visible` o `message`) que controla la pantalla. No hay almacén global ni proveedor que montar. Para reemplazar un `Alert.alert`:

```tsx
<AlertDialog
  visible={confirming}
  title="¿Cancelar la solicitud?"
  description="Los operadores dejarán de verla."
  confirmLabel="Cancelar solicitud"
  cancelLabel="Volver"
  onConfirm={cancelService}
  onCancel={() => setConfirming(false)}
/>
```

## D3 — Dónde vive cada cosa

`src/components/ui/` para lo común y `src/components/` para lo de dominio. Los textos de tipo de servicio van junto al mapa de estados (`src/lib/status.ts`).

## D4 — MapPicker aparte

`MapPicker` tiene las mismas props que `LocationPicker` (más `hint`), para que cada pantalla cambie solo el import. Los dos antiguos se borran cuando no quede ninguna. El marcador sigue siendo un punto: un SVG dentro de `PointAnnotation` puede quedar en blanco en Android.

## D5 — Pruebas

Jest en `app/__tests__/components/`. El doble de `@rnmapbox/maps` va en `__tests__/helpers/setup.ts`. Ningún componente llama a la API: `fakeApi` sigue siendo el único lugar donde se simula.
