# Propuesta — 54: aceptar solo coordenadas dentro de Colombia

**Issue:** #54 (DCC-21) · **Rama:** `feature/54-coordenadas-colombia` · **Relacionado:** #20 (área de servicio en la app)

## Por qué

Decisión de Eliab (16-nov-2026): limitar las coordenadas a Colombia. Hoy `inputBounds.schema.ts` acepta cualquier punto del mundo, así que el backend recibiría un servicio en otro país aunque la app arranque en Cartagena.

## Qué cambia

- Constantes con el rectángulo de Colombia (latitud -4,3 a 13,6; longitud -82,0 a -66,8, con San Andrés y Providencia) en `inputBounds.schema.ts`.
- Los esquemas de coordenadas (origen y destino del servicio, `/services/nearby`, ubicación del operador y su perfil) usan ese rectángulo.
- Fuera del rectángulo: 400 con "Por ahora Destrabe solo funciona en Colombia".
- Pruebas y datos de prueba con puntos dentro de Colombia.

## Fuera de alcance

Cambios en la app (#20), `CHECK` en la base de datos (hay filas viejas con coordenadas de Santiago) y el polígono exacto de la frontera.

## Rollback

Revertir el PR. Sin migración ni feature flag: es una regla del servidor para todos los usuarios.
