# Spec — 69: el teclado tapa los campos de los formularios

**Issue:** #69 (DCC-30) · **Tipo:** fix

## Qué falla

En Android, con Expo SDK 58 (edge-to-edge activo), el teclado no redimensiona la ventana. Las pantallas usan `KeyboardAvoidingView` con `behavior` solo en iOS (`Platform.OS === 'ios' ? 'padding' : undefined`), así que en Android no hacen nada y el teclado tapa el campo con foco (Descripción y Foto en Nuevo servicio, los campos del perfil de operador, y los de número y código). Además, Descripción no muestra el error cuando pasa de 500 caracteres: solo aparece una alerta al enviar.

## REQ-KB-001: el teclado no tapa el campo con foco

`keyboardAvoidingBehavior()` devuelve `'padding'` en iOS y en Android. Lo usan Nuevo servicio, perfil de operador, número y código. Los formularios con varios campos siguen dentro de un `ScrollView` con `keyboardShouldPersistTaps="handled"`.

```gherkin
Escenario: Android
  Dado Platform.OS = 'android'
  Entonces el comportamiento es 'padding' (no undefined)
Escenario: iOS
  Entonces el comportamiento es 'padding'
Escenario: pantallas
  Dado Nuevo servicio, perfil de operador, número y código
  Entonces ninguna deja el behavior solo para iOS
```

## REQ-KB-002: Descripción con altura fija y error visible

La descripción tiene altura fija y se desplaza por dentro. Con más de 500 caracteres (`SERVICE_DESCRIPTION_MAX_LENGTH`) el campo se marca y muestra bajo él "La descripción no puede pasar de 500 caracteres (llevas N)."; no se recorta lo escrito ni se cuelga la app. Con 500 o menos no hay error.

```gherkin
Escenario: 501 caracteres
  Entonces descriptionError devuelve el mensaje con "501"
Escenario: 500 caracteres
  Entonces descriptionError devuelve null
```

## Fuera de alcance

Prueba en un Android real (se adjunta en el PR si hay dispositivo; si no, queda como verificación manual pendiente).
