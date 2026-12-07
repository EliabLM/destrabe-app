# Propuesta — 131: componentes comunes y de dominio del Design

**Issue:** #131 (DCC-39) · **Spec padre:** #129 · **Rama:** `feature/131-componentes`

## Por qué

Los tickets 3 a 9 de #129 arman las pantallas del Design. Sin un juego común de componentes, cada pantalla inventaría los suyos.

## Qué cambia

- Componentes comunes en `app/src/components/ui/`: Button completo, Input, Checkbox, Switch, ToggleGroup, StatusBadge, Card, Alert, AlertDialog, Skeleton, Sheet, Toast y EmptyState.
- Compuestos de dominio en `app/src/components/`: ServiceCard, QuoteCard y MapPicker.
- Dos colores del Design que faltaban en el tema: texto deshabilitado e interruptor encendido.
- Se borran `ServiceCard`, `QuoteCard` y `StatusBadge` antiguos: ninguna pantalla los usaba.

## Fuera de alcance

Usar los componentes en las pantallas, reemplazar cada `Alert.alert`, la barra de pestañas, el encabezado y el botón flotante (tickets 3 a 9), y el modo oscuro. `LocationPicker` y `MapboxPicker` siguen hasta que las pantallas pasen a `MapPicker`.

## Rollback

Revertir el PR. Sin migración, sin cambios de backend ni de pantallas.
