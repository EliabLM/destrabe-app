# Spec — 102: el teclado tapa el modal de cotización del operador

**Issue:** #102 (DCC-31) · **Tipo:** fix · **Relacionado:** #69 / #101

## Qué falla

En Servicios cercanos, el modal «Cotizar Servicio» tiene tres campos (Monto, Minutos estimados y Nota, multilínea) dentro de un `Modal` sin `KeyboardAvoidingView`. Con Expo SDK 58 (edge-to-edge) Android no redimensiona la ventana, así que el teclado tapa los campos de abajo.

## REQ-KB-003: el teclado no tapa los campos del modal

El contenido del modal va en un `KeyboardAvoidingView` con `behavior={keyboardAvoidingBehavior()}` (el helper de #69) y dentro de un `ScrollView` con `keyboardShouldPersistTaps="handled"`, por si el formulario no cabe. El modal no está bajo un header de stack, así que no lleva `keyboardVerticalOffset` ni `useHeaderHeight`.

```gherkin
Escenario: teclado abierto en Android
  Dado el modal de cotización abierto
  Cuando el operador toca Nota
  Entonces el formulario sube sobre el teclado y el campo se ve mientras escribe
Escenario: formulario más alto que el espacio libre
  Entonces el contenido se desplaza y los toques en botones siguen funcionando
```

## Fuera de alcance

Prueba en un Android real (queda como verificación manual si no hay dispositivo).
