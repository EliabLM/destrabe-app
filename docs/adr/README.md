# Decisiones por zona

Antes de cambiar código, busque su zona y lea los ADR que le aplican. El código no los menciona.

| Zona                    | ADR                                                     | Qué decide                                                         |
| ----------------------- | ------------------------------------------------------- | ------------------------------------------------------------------ |
| Todo el repo            | [ADR-007](../architecture/spec-tecnica-destrabe-app.md) | Monorepo con npm workspaces                                        |
| `app`                   | [ADR-001](../architecture/spec-tecnica-destrabe-app.md) | React Native con Expo                                              |
| `app`: mapas            | [ADR-005](../architecture/spec-tecnica-destrabe-app.md) | Mapbox como proveedor de mapas                                     |
| `backend`               | [ADR-002](../architecture/spec-tecnica-destrabe-app.md) | Express y TypeScript en lugar de NestJS                            |
| `backend`: tiempo real  | [ADR-004](../architecture/spec-tecnica-destrabe-app.md) | Socket.io en el mismo proceso                                      |
| Sesión e ingreso        | [ADR-003](./ADR-003-better-auth.md)                     | Better Auth con Postgres propio; `phoneNumber` se lee como `phone` |
| Sesión e ingreso: SMS   | [ADR-008](../architecture/spec-tecnica-destrabe-app.md) | Plivo como proveedor del OTP                                       |
| Sesión e ingreso: SMS   | [ADR-009](./ADR-009-otp-moviles-colombianos.md)         | OTP solo a móviles colombianos                                     |
| Listas de datos propios | [ADR-013](./ADR-013-identidad-desde-la-sesion.md)       | La identidad sale de la sesión, nunca de la consulta               |
| Coordenadas y mapas     | [ADR-010](./ADR-010-coordenadas-en-colombia.md)         | Solo se aceptan puntos dentro de Colombia                          |
| Cotizaciones            | [ADR-011](./ADR-011-aceptar-con-importe-visto.md)       | Se acepta con el importe que el cliente vio                        |
| Cotizaciones y pagos    | [ADR-012](./ADR-012-comision-solo-en-backend.md)        | La comisión se calcula solo en el backend                          |
| Pagos                   | [ADR-006](../architecture/spec-tecnica-destrabe-app.md) | Mercado Pago como pasarela                                         |

## Agregar uno

- Un ADR por decisión, en `ADR-NNN-<tema>.md`, con la línea "Aplica a" y una fila en la tabla por cada zona.
- Tome el número que sigue. Los ADR-001 a ADR-008, salvo el 003, están en la sección final de la spec técnica. Salte el 016: en este repo ya nombra un ADR de infraestructura.
- Si la decisión cambia, marque el anterior como reemplazado y escriba uno nuevo.
