# 20 — Diseño: ubicación con GPS y pin ajustable

- **`shared/src/location.ts`:** `DEFAULT_CENTER`, `parseDefaultCenter`. Sin dependencias de React Native.
- **`app/src/lib/location.ts` (lógica pura):** `initialPickerCenter`, `locationFromPermission`, `defaultCenter()` (lee `EXPO_PUBLIC_DEFAULT_CENTER`). Se prueba con Vitest como el resto de la lógica de la app.
- **`app/src/lib/useDeviceLocation.ts`:** hook sobre `expo-location` (`requestForegroundPermissionsAsync`, `getCurrentPositionAsync`) que usa `locationFromPermission`.
- **`MapboxPicker`:** recibe el valor y `onPick`; centra con `initialPickerCenter`; pin `PointAnnotation` con `draggable` y `onDragEnd`; toque en el mapa mueve el pin.
- **`LocationPicker`:** une el hook y `MapboxPicker`; al abrir sin valor propone la posición GPS o Cartagena.
- **Pantallas:** `NewServiceScreen`, `NearbyServicesScreen`, `AvailableToggleScreen` usan `LocationPicker`; `OperatorProfileScreen` pierde los campos de coordenadas.
- **`app.json`:** plugin `expo-location` con `locationWhenInUsePermission` en español; `.env.example` documenta `EXPO_PUBLIC_DEFAULT_CENTER`.
- **Sin flags nuevos.** Sin cambios en backend.
