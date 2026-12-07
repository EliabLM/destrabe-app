# Spec: APK de demo de Android en un Release (#127)

## Qué cambia

- Un workflow nuevo, `.github/workflows/apk-demo.yml`, compila el APK de `app/` en GitHub Actions, sin cuenta de Expo ni EAS, y lo publica en un GitHub Release. `ci.yml` no cambia.
- La app deja de exigir `EXPO_PUBLIC_MAPBOX_TOKEN` para arrancar. Hoy sin él muestra la pantalla de error de entorno y no llega al login.

## Comportamiento esperado

- Disparadores: solo `workflow_dispatch` y push de tags `demo-*`.
- `expo prebuild --platform android` y `./gradlew assembleRelease` para `arm64-v8a` y `armeabi-v7a`, con `EXPO_PUBLIC_API_URL=https://destrabe.posagil.com`.
- Firma: la keystore de debug que genera `expo prebuild` (la de la plantilla de React Native, pública). Sirve para la demo, no para una tienda.
- El workflow falla si la URL de la API no está en el bundle del APK.
- Release: el tag que lo disparó; a mano, `demo-AAAAMMDD` (hora de Colombia), con sufijo `-2`, `-3`… si ya existe.
- Permisos: `contents: read`; solo el job que publica el Release tiene `contents: write`.
- Acciones fijadas por SHA.
- Mapbox: `EXPO_PUBLIC_MAPBOX_TOKEN` es un secreto opcional del repo. Sin él, el mapa muestra el marcador de posición y la ubicación solo sale del GPS. `RNMAPBOX_MAPS_DOWNLOAD_TOKEN` también es opcional: Mapbox ya no lo exige para descargar el SDK.

## Escenarios

- Dado un build sin token de Mapbox, cuando se abre la app, entonces llega al login.
- Dado un build sin `EXPO_PUBLIC_API_URL`, cuando se abre la app, entonces sigue la pantalla de error de entorno.
- Lanzado a mano, el workflow termina en verde y deja un Release con el `.apk`.
- Con el push de un tag `demo-x`, el Release `demo-x` lleva el `.apk`.

## Fuera de alcance

iOS, tiendas, EAS y keystore propia.
