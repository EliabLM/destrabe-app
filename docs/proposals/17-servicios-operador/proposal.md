# Propuesta — 17: servicios asignados al operador

**Issue:** #17 (DCC-10) · **Rama:** `feature/17-servicios-operador` · **Depende de:** #9 (cerrado)

## Por qué

La pantalla "Activo" del operador llama a `GET /services`, que es solo para clientes, y recibe 403 (DES-A13). No existe un endpoint con el que el operador vea los servicios que tiene asignados.

## Qué cambia

- Nuevo `GET /api/operator/services?status=ACTIVE|COMPLETED&limit&cursor` (rol OPERATOR): servicios cuyo `assignedOperatorProfileId` es el perfil del operador de la sesión, paginados por cursor igual que `GET /services`.
- Cada elemento trae origen, destino, descripción, contacto mínimo del cliente (nombre y teléfono) y el estado del pago.
- Esquemas de query y respuesta en `shared/`.

## Alternativas descartadas

- Abrir `GET /services` al rol OPERATOR: mezcla dos listas con reglas de acceso distintas en un mismo handler y rompe el contrato de DES-02a (solo CLIENT).
- Un filtro `operatorProfileId` en la query: la identidad debe salir solo de la sesión.

## Fuera de alcance

La pantalla de la app (DCC-12). Sin migración. El endpoint va detrás del flag `serviciosOperador` (`requireFeature`, 404 si está apagado), como los demás endpoints nuevos visibles para el usuario (`docs/runbooks/feature-flags.md`). DCC-12 usará `useFeature('serviciosOperador')` en la pantalla del operador.

## Rollback

Revertir el PR. Sin migración.
