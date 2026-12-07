import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import { validarTituloPr } from '../validar-titulo-pr.mjs';

describe('validarTituloPr', () => {
  it.each([
    'feat: agregar pantalla de pago',
    'fix(app): corregir el teclado en el modal',
    'feat(api)!: quitar el campo antiguo',
    'revert!: revertir el cambio de pagos',
    'ci(ci): revisar el título del PR',
    'chore(deps-dev): actualizar vitest',
  ])('acepta "%s"', (titulo) => {
    expect(validarTituloPr(titulo).ok).toBe(true);
  });

  it.each([
    'Agregar pantalla de pago',
    'feature: agregar pantalla',
    'Fix: corregir algo',
    'fix:sin espacio',
    'fix(): ámbito vacío',
    'fix(app) corregir sin dos puntos',
    'fix: ',
    'fix:  doble espacio',
    '',
  ])('rechaza "%s"', (titulo) => {
    const r = validarTituloPr(titulo);
    expect(r.ok).toBe(false);
    expect(r.mensaje).toContain('tipo(ámbito): descripción');
  });

  it('rechaza un título de más de una línea', () => {
    expect(validarTituloPr('fix: algo\nmás').ok).toBe(false);
  });
});
