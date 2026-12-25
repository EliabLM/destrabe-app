# Feature flags por usuario

Mecanismo para desplegar una feature **apagada para todos menos para una
allowlist** (en la práctica, el dueño del producto) y liberarla a todos cuando
esté bien. No hay servicios externos: el estado vive en la variable de entorno
`FEATURE_FLAGS` del backend.

## Qué va detrás de un flag

**Hoy ninguna feature está obligada a llevar flag.** Decisión de Eliab
(6-dic-2026): mientras no haya clientes pagos en producción, las features
nuevas se despliegan directamente, sin flag, para ir más rápido. El mecanismo
y los flags existentes (incluido `serviciosOperador`) se quedan.

- **Opcional:** un flag es una herramienta, no un requisito. Úsalo solo si una
  feature concreta lo justifica (p. ej. probarla en producción con una
  allowlist antes de abrirla).
- **Se revisa la regla** cuando haya clientes pagos en producción; a partir de
  ahí volverá a valorarse exigir flags para las features visibles.
- Correcciones, parches de seguridad, refactors e infraestructura nunca llevan
  flag.

## Piezas

| Pieza                                     | Dónde                                      |
| ----------------------------------------- | ------------------------------------------ |
| Catálogo de flags (constante tipada)      | `shared/src/featureFlags.ts`               |
| Formato y validación de `FEATURE_FLAGS`   | `backend/src/lib/featureFlagsConfig.ts`    |
| `isFeatureEnabled` / `getEnabledFeatures` | `backend/src/lib/featureFlags.ts`          |
| Middleware `requireFeature(flag)` (404)   | `backend/src/middleware/requireFeature.ts` |
| `GET /api/me/features`                    | `backend/src/routes/me.routes.ts`          |
| Store de la app y hook `useFeature(flag)` | `app/src/stores/featuresStore.ts`          |

## Flags en uso

| Flag                | Qué protege                                                                                                                                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pagoSimulado`      | `POST /payments/:id/simulate` (#16): el cliente dueño aprueba o rechaza su pago en la demo. Además exige `PAYMENT_GATEWAY=stub`; si no, responde 404.                                                                                                                       |
| `reintentoPago`     | Sin uso desde #231: reintentar un pago rechazado y cancelar un servicio por confirmar ya no dependen del flag, y un servicio `ACTIVE` está pagado y no se cancela. Se conserva en el catálogo porque producción lo tiene en `FEATURE_FLAGS`; retirarlo es un cambio aparte. |
| `serviciosOperador` | `GET /api/operator/services` (#17): lista de servicios asignados al operador (pantalla "Activo"). Con el flag apagado responde 404. La app lo lee con `useFeature('serviciosOperador')` (DCC-12).                                                                           |
| `ubicacionGps`      | Reservado para la ubicación por GPS de la app.                                                                                                                                                                                                                              |

## 1. Crear un flag

Añade el nombre (camelCase) al catálogo en `shared/src/featureFlags.ts`:

```ts
export const FEATURE_FLAGS = [
  'pagoSimulado',
  'ubicacionGps',
  'reintentoPago',
  'serviciosOperador',
  'miFeature',
] as const;
```

Sin configurar, el flag está **apagado para todos** (falla cerrado), así que
el código puede fusionarse y desplegarse sin riesgo.

## 2. Proteger el código

**Backend, ruta entera** (después de `requireAuth`; responde 404 como si la
ruta no existiera):

```ts
import { requireFeature } from '../middleware/requireFeature';

router.post('/algo', requireAuth, requireFeature('miFeature'), handler);
```

**Backend, lógica dentro de un handler:**

```ts
import { isFeatureEnabled } from '../lib/featureFlags';

if (await isFeatureEnabled('miFeature', (req as AuthedRequest).user)) {
  // comportamiento nuevo
}
```

**App** (los flags se cargan solos al iniciar sesión y al reabrir la app):

```tsx
import { useFeature } from '../stores/featuresStore';

const showNueva = useFeature('miFeature');
return showNueva ? <BotonNuevo /> : null;
```

La app pide los flags tras un `/api/me` correcto (al iniciar sesión o al
reabrirla). Si `/api/me/features` falla, usa los últimos conocidos de ese
usuario; si no hay, todo apagado. Sin red al abrir la app se ve "Sin conexión" y
los flags no se cargan hasta que `/api/me` responda, así que no hay modo offline
real.
Ocultar en la app es solo UX: la protección real es el backend.

## 3. Activarlo solo para mí (allowlist)

**Valida el JSON antes de pegarlo en Coolify** (desde la raíz del repo, con
`npm install` y `npm run build -w @destrabe/shared` hechos). Usa el mismo
parser que el arranque del backend y devuelve el valor en una línea:

```bash
npm run flags:check -w @destrabe/backend -- '{"miFeature":{"mode":"allowlist","users":["+573001234567"]}}'
```

Si responde `FEATURE_FLAGS inválida: ...`, corrige antes de guardar. Si aun
así un despliegue no arranca, vuelve a poner el valor anterior de la variable
en Coolify y redespliega.

En Coolify → aplicación del backend → _Environment Variables_, define
`FEATURE_FLAGS` (JSON en una sola línea) y **redespliega**:

```json
{ "miFeature": { "mode": "allowlist", "users": ["+573001234567"] } }
```

`users` acepta teléfonos E.164 con `+` (lo más cómodo) o ids de usuario. Un
teléfono sin `+` (solo dígitos) se rechaza al validar. Para ver
el cambio en la app, ciérrala y vuelve a abrirla (o vuelve a iniciar sesión).

## 4. Liberarlo para todos

Cambia el modo a `all` en Coolify y redespliega:

```json
{ "miFeature": "all" }
```

Para apagarlo de emergencia: `"miFeature": "off"` (o quitar la clave) y
redesplegar.

## 5. Retirar el flag (limpieza)

Cuando la feature lleve un tiempo liberada, un PR quita los `requireFeature` /
`isFeatureEnabled` / `useFeature` de ese flag y lo borra del catálogo. Luego se
quita su clave de `FEATURE_FLAGS` en Coolify. Si la variable menciona un flag
que ya no está en el catálogo, el backend arranca igual y solo deja un aviso
en el log.

## Formato y errores

Modos: `"off"`, `"all"` o `{ "mode": "off" | "allowlist" | "all", "users": [...] }`.
JSON roto, un modo desconocido, una clave mal escrita (p. ej. `user` en vez de
`users`) o un teléfono que no sea E.164 (también sin `+`) **hacen fallar el arranque** con un
mensaje `FEATURE_FLAGS inválida: ...` que indica el campo. Si un despliegue no
arranca tras tocar la variable, revisa ese mensaje en los logs de Coolify.

## Más adelante

La lógica consulta un `FeatureFlagStore` (`setFeatureFlagStore`). Para mover
los flags a una tabla en BD basta con otro store; los llamadores no cambian.
