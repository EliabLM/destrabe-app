# Propuesta — 20: ubicación con GPS y pin ajustable, Cartagena por defecto

**Issue:** #20 (DCC-13) · **Rama:** `feature/dcc-13-ubicacion-gps` · **Depende de:** #13, #18 (cerrados)

## Por qué

Las ubicaciones de la app están fijas en Santiago de Chile y el operador escribe latitud y longitud a mano. Un operador en Colombia no ve los servicios creados en Colombia (DES-A14). Además, "Nuevo servicio" pide coordenadas en texto y no muestra mapa.

## Qué cambia

- Ubicación con GPS real (`expo-location`, permiso solo "mientras se usa la app", textos en español en `app.json`).
- Un selector de ubicación con pin arrastrable, que abre en la posición GPS. Sin permiso o sin señal abre en Cartagena y se elige el punto en el mapa.
- `DEFAULT_CENTER` (Cartagena, 10.391, -75.479) en `shared/`, sobrescribible con `EXPO_PUBLIC_DEFAULT_CENTER`.
- El selector se usa en nuevo servicio (origen y destino), servicios cercanos del operador y disponibilidad del operador.
- Se quitan `MOCK_LAT`/`MOCK_LNG` y la entrada manual de latitud y longitud del perfil del operador.

## Alternativas descartadas

- Flag `ubicacionGps`: sin feature flags (decisión de Eliab, 6-dic). El GPS va directo. El flag que ya existe en `shared/` no se toca.
- Geocodificación de direcciones y seguimiento en segundo plano: fuera de alcance.

## Fuera de alcance

`/nearby` (DCC-07) y la validación de coordenadas de Colombia (#54). Sin migración.

## Rollback

Revertir el PR.
